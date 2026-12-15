'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Loader2,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Product, Promoter, Store } from '@/types/database';
import {
  CONSUMER_COMMENT_OPTIONS,
  EXPOSURE_OPTIONS,
  GONDOLA_STATUSES,
  LOSS_REASONS,
  PDV_SUPPLIES_STATUSES,
  PROMOTION_OPTIONS,
  SUPPLY_STATUSES,
  calculateDurationHours,
  formatCurrency,
  formatDateBR,
  formatPercent,
} from '@/lib/format';
import { compressImageFile } from '@/lib/imageCompression';

interface ProductSaleDraft {
  product_id: string;
  worked: '' | 'Sim' | 'Não';
  quantity_sold: string;
  store_price: string;
  initial_stock: string;
  final_stock: string;
  notes: string;
}

interface CompetitorDraft {
  id: string;
  brand_name: string;
  product_name: string;
  related_product_id: string;
  weight_grams: string;
  weight_unit?: 'g' | 'kg';
  shelf_price: string;
  on_promotion: string;
  declared_quantity_sold: string;
}

interface PhotoAttachment {
  file: File;
  previewUrl: string;
}

const STEPS = [
  { id: 1, title: 'Identificação', short: '1. Ação' },
  { id: 2, title: 'Vendas dos Produtos', short: '2. Vendas' },
  { id: 3, title: 'Estoque e Insumos', short: '3. Estoque' },
  { id: 4, title: 'Concorrência', short: '4. Concorr.' },
  { id: 5, title: 'Degustação e Consumidor', short: '5. Degust.' },
  { id: 6, title: 'Status no PDV', short: '6. PDV' },
  { id: 7, title: 'Fotos', short: '7. Fotos' },
  { id: 8, title: 'Conferência e Envio', short: '8. Enviar' },
];

const DRAFT_STORAGE_KEY = 'sulminas_closing_draft_v1';

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface PromoterFormProps {
  initialCatalog?: {
    promoters: Promoter[];
    stores: Store[];
    products: Product[];
    error: string | null;
  };
}

export function PromoterForm({ initialCatalog }: PromoterFormProps) {
  const hasServerCatalog = Boolean(initialCatalog && !initialCatalog.error && initialCatalog.products.length > 0);
  const [loadingCatalog, setLoadingCatalog] = useState(!hasServerCatalog);
  const [catalogError, setCatalogError] = useState<string | null>(initialCatalog?.error || null);
  const [promoters, setPromoters] = useState<Promoter[]>(initialCatalog?.promoters || []);
  const [stores, setStores] = useState<Store[]>(initialCatalog?.stores || []);
  const [products, setProducts] = useState<Product[]>(initialCatalog?.products || []);

  const [step, setStep] = useState(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [uploadSessionId, setUploadSessionId] = useState<string>(createSessionId);

  // Honeypot anti-spam
  const [website, setWebsite] = useState('');

  // Etapa 1
  const [promoterId, setPromoterId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [actionDate, setActionDate] = useState(getTodayISO);
  const [entryTime, setEntryTime] = useState('');
  const [exitTime, setExitTime] = useState('');
  const [storeReleaseDelay, setStoreReleaseDelay] = useState<'Não' | 'Sim'>('Não');
  const [storeReleaseDelayReason, setStoreReleaseDelayReason] = useState('');

  // Etapa 2
  const [productSales, setProductSales] = useState<Record<string, ProductSaleDraft>>(() => {
    const initial: Record<string, ProductSaleDraft> = {};
    (initialCatalog?.products || []).forEach((p) => {
      initial[p.id] = {
        product_id: p.id,
        worked: '',
        quantity_sold: '',
        store_price: '',
        initial_stock: '',
        final_stock: '',
        notes: '',
      };
    });
    return initial;
  });

  // Etapa 3
  const [cupsInitial, setCupsInitial] = useState('');
  const [boxesInitial, setBoxesInitial] = useState('');
  const [cupsTasting, setCupsTasting] = useState('');
  const [tubesRequeijaoUsed, setTubesRequeijaoUsed] = useState('');
  const [tubesCheddarUsed, setTubesCheddarUsed] = useState('');
  const [toastPacksStarted, setToastPacksStarted] = useState('');
  const [hadLosses, setHadLosses] = useState<'Não' | 'Sim'>('Não');
  const [cupsLost, setCupsLost] = useState('');
  const [lossReasons, setLossReasons] = useState<string[]>([]);
  const [cupsRemaining, setCupsRemaining] = useState('');
  const [boxesRemaining, setBoxesRemaining] = useState('');
  const [toastsLeftover, setToastsLeftover] = useState<'' | 'Sim' | 'Não'>('');
  const [toastPacksLeftover, setToastPacksLeftover] = useState('');
  const [supplyToastsStatus, setSupplyToastsStatus] = useState<string>(SUPPLY_STATUSES[0]);
  const [supplySpoonsStatus, setSupplySpoonsStatus] = useState<string>(SUPPLY_STATUSES[0]);
  const [supplyNapkinsStatus, setSupplyNapkinsStatus] = useState<string>(SUPPLY_STATUSES[0]);

  // Etapa 4
  const [competitors, setCompetitors] = useState<CompetitorDraft[]>([
    {
      id: 'comp-1',
      brand_name: '',
      product_name: '',
      related_product_id: '',
      weight_grams: '',
      weight_unit: 'g',
      shelf_price: '',
      on_promotion: '',
      declared_quantity_sold: '',
    },
  ]);
  const [sulminasExposure, setSulminasExposure] = useState('');
  const [competitorNotes, setCompetitorNotes] = useState('');

  // Etapa 5
  const [clientsTasted, setClientsTasted] = useState('');
  const [clientsBought, setClientsBought] = useState('');
  const [promoterPerception, setPromoterPerception] = useState('');
  const [consumerComments, setConsumerComments] = useState<string[]>([]);
  const [consumerNotes, setConsumerNotes] = useState('');

  // Etapa 6
  const [gondolaStatus, setGondolaStatus] = useState('');
  const [pdvSuppliesStatus, setPdvSuppliesStatus] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [restockRequest, setRestockRequest] = useState('');

  // Etapa 7
  const [gondolaPhoto, setGondolaPhoto] = useState<PhotoAttachment | null>(null);
  const [promoterPhoto, setPromoterPhoto] = useState<PhotoAttachment | null>(null);
  const [competitorPhotos, setCompetitorPhotos] = useState<PhotoAttachment[]>([]);
  const [damagedPhotos, setDamagedPhotos] = useState<PhotoAttachment[]>([]);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const res = await fetch('/api/public/catalog', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setCatalogError(data.error || 'Não foi possível carregar os dados iniciais.');
        return;
      }
      setPromoters(data.promoters || []);
      setStores(data.stores || []);
      setProducts(data.products || []);

      const initialSales: Record<string, ProductSaleDraft> = {};
      (data.products || []).forEach((p: Product) => {
        initialSales[p.id] = {
          product_id: p.id,
          worked: '',
          quantity_sold: '',
          store_price: '',
          initial_stock: '',
          final_stock: '',
          notes: '',
        };
      });
      setProductSales(initialSales);
    } catch {
      setCatalogError('Falha de conexão com o servidor. Verifique sua internet e recarregue.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    if (!hasServerCatalog) {
      loadCatalog();
    }
  }, [hasServerCatalog]);

  // Restaurar rascunho local (apenas preenchimento em andamento — nunca conta como enviado)
  useEffect(() => {
    if (loadingCatalog || products.length === 0) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.promoterId) setPromoterId(d.promoterId);
      if (d.storeId) setStoreId(d.storeId);
      if (d.actionDate) setActionDate(d.actionDate);
      if (d.entryTime) setEntryTime(d.entryTime);
      if (d.exitTime) setExitTime(d.exitTime);
      if (d.storeReleaseDelay) setStoreReleaseDelay(d.storeReleaseDelay);
      if (d.storeReleaseDelayReason) setStoreReleaseDelayReason(d.storeReleaseDelayReason);
      if (d.productSales) setProductSales((prev) => ({ ...prev, ...d.productSales }));
      if (d.cupsInitial) setCupsInitial(d.cupsInitial);
      if (d.boxesInitial) setBoxesInitial(d.boxesInitial);
      if (d.cupsTasting) setCupsTasting(d.cupsTasting);
      if (d.tubesRequeijaoUsed) setTubesRequeijaoUsed(d.tubesRequeijaoUsed);
      if (d.tubesCheddarUsed) setTubesCheddarUsed(d.tubesCheddarUsed);
      if (d.toastPacksStarted) setToastPacksStarted(d.toastPacksStarted);
      if (d.hadLosses) setHadLosses(d.hadLosses);
      if (d.cupsLost) setCupsLost(d.cupsLost);
      if (Array.isArray(d.lossReasons)) setLossReasons(d.lossReasons);
      if (d.cupsRemaining) setCupsRemaining(d.cupsRemaining);
      if (d.boxesRemaining) setBoxesRemaining(d.boxesRemaining);
      if (d.toastsLeftover) setToastsLeftover(d.toastsLeftover);
      if (d.toastPacksLeftover) setToastPacksLeftover(d.toastPacksLeftover);
      if (d.supplyToastsStatus) setSupplyToastsStatus(d.supplyToastsStatus);
      if (d.supplySpoonsStatus) setSupplySpoonsStatus(d.supplySpoonsStatus);
      if (d.supplyNapkinsStatus) setSupplyNapkinsStatus(d.supplyNapkinsStatus);
      if (Array.isArray(d.competitors) && d.competitors.length > 0) setCompetitors(d.competitors);
      if (d.sulminasExposure) setSulminasExposure(d.sulminasExposure);
      if (d.competitorNotes) setCompetitorNotes(d.competitorNotes);
      if (d.clientsTasted) setClientsTasted(d.clientsTasted);
      if (d.clientsBought) setClientsBought(d.clientsBought);
      if (d.promoterPerception) setPromoterPerception(d.promoterPerception);
      if (Array.isArray(d.consumerComments)) setConsumerComments(d.consumerComments);
      if (d.consumerNotes) setConsumerNotes(d.consumerNotes);
      if (d.gondolaStatus) setGondolaStatus(d.gondolaStatus);
      if (d.pdvSuppliesStatus) setPdvSuppliesStatus(d.pdvSuppliesStatus);
      if (d.generalNotes) setGeneralNotes(d.generalNotes);
      if (d.restockRequest) setRestockRequest(d.restockRequest);
      setDraftRestored(true);
    } catch {
      // ignora rascunho corrompido
    }
  }, [loadingCatalog, products.length]);

  // Salvar rascunho automático no navegador durante o preenchimento
  useEffect(() => {
    if (loadingCatalog || submittedMessage) return;
    if (!promoterId && !storeId && !entryTime && !gondolaStatus) return;
    try {
      const draft = {
        promoterId,
        storeId,
        actionDate,
        entryTime,
        exitTime,
        storeReleaseDelay,
        storeReleaseDelayReason,
        productSales,
        cupsInitial,
        boxesInitial,
        cupsTasting,
        tubesRequeijaoUsed,
        tubesCheddarUsed,
        toastPacksStarted,
        hadLosses,
        cupsLost,
        lossReasons,
        cupsRemaining,
        boxesRemaining,
        toastsLeftover,
        toastPacksLeftover,
        supplyToastsStatus,
        supplySpoonsStatus,
        supplyNapkinsStatus,
        competitors,
        sulminasExposure,
        competitorNotes,
        clientsTasted,
        clientsBought,
        promoterPerception,
        consumerComments,
        consumerNotes,
        gondolaStatus,
        pdvSuppliesStatus,
        generalNotes,
        restockRequest,
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignora erro de quota
    }
  }, [
    loadingCatalog,
    submittedMessage,
    promoterId,
    storeId,
    actionDate,
    entryTime,
    exitTime,
    storeReleaseDelay,
    storeReleaseDelayReason,
    productSales,
    cupsInitial,
    boxesInitial,
    cupsTasting,
    tubesRequeijaoUsed,
    tubesCheddarUsed,
    toastPacksStarted,
    hadLosses,
    cupsLost,
    lossReasons,
    cupsRemaining,
    boxesRemaining,
    toastsLeftover,
    toastPacksLeftover,
    supplyToastsStatus,
    supplySpoonsStatus,
    supplyNapkinsStatus,
    competitors,
    sulminasExposure,
    competitorNotes,
    clientsTasted,
    clientsBought,
    promoterPerception,
    consumerComments,
    consumerNotes,
    gondolaStatus,
    pdvSuppliesStatus,
    generalNotes,
    restockRequest,
  ]);

  const durationHours = useMemo(
    () => calculateDurationHours(entryTime, exitTime),
    [entryTime, exitTime]
  );

  const totalUnitsDraft = useMemo(() => {
    return Object.values(productSales).reduce((acc, s) => {
      if (s.worked !== 'Sim' || s.quantity_sold === '') return acc;
      return acc + (Number(s.quantity_sold) || 0);
    }, 0);
  }, [productSales]);

  const conversionPreview = useMemo(() => {
    const tasted = Number(clientsTasted);
    const bought = Number(clientsBought);
    if (!clientsTasted || !clientsBought || tasted <= 0 || Number.isNaN(tasted) || Number.isNaN(bought)) {
      return null;
    }
    return (bought / tasted) * 100;
  }, [clientsTasted, clientsBought]);

  const requiresDamagedPhoto =
    hadLosses === 'Sim' &&
    lossReasons.some((r) => r === 'Vencidos' || r === 'Estufados');

  const toggleLossReason = (reason: string) => {
    setLossReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  };

  const selectedPromoter = promoters.find((p) => p.id === promoterId);
  const selectedStore = stores.find((s) => s.id === storeId);

  const updateProductSale = (productId: string, patch: Partial<ProductSaleDraft>) => {
    setProductSales((prev) => ({
      ...prev,
      [productId]: { ...prev[productId], ...patch },
    }));
  };

  const addCompetitorRow = () => {
    setCompetitors((prev) => [
      ...prev,
      {
        id: `comp-${Date.now()}`,
        brand_name: '',
        product_name: '',
        related_product_id: '',
        weight_grams: '',
        shelf_price: '',
        on_promotion: '',
        declared_quantity_sold: '',
      },
    ]);
  };

  const updateCompetitorRow = (id: string, patch: Partial<CompetitorDraft>) => {
    setCompetitors((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCompetitorRow = (id: string) => {
    setCompetitors((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const toggleComment = (comment: string) => {
    setConsumerComments((prev) =>
      prev.includes(comment) ? prev.filter((c) => c !== comment) : [...prev, comment]
    );
  };

  const handleSinglePhoto = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<PhotoAttachment | null>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    try {
      const compressed = await compressImageFile(file);
      setter({ file: compressed, previewUrl: URL.createObjectURL(compressed) });
    } finally {
      setCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleMultiPhotos = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<PhotoAttachment[]>>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setCompressingPhoto(true);
    try {
      const compressedList: PhotoAttachment[] = [];
      for (const f of files) {
        const compressed = await compressImageFile(f);
        compressedList.push({ file: compressed, previewUrl: URL.createObjectURL(compressed) });
      }
      setter((prev) => [...prev, ...compressedList]);
    } finally {
      setCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (!promoterId) return 'Selecione o nome da demonstradora.';
      if (!storeId) return 'Selecione a rede e unidade da loja.';
      if (!actionDate) return 'Informe a data da ação.';
      if (!entryTime || !exitTime) return 'Informe os horários de entrada e saída.';
      if (durationHours <= 0) return 'O horário de saída deve ser maior que o horário de entrada.';
      if (storeReleaseDelay === 'Sim' && !storeReleaseDelayReason.trim()) {
        return 'Informe o motivo do atraso na liberação da loja.';
      }
    }

    if (s === 2) {
      for (const p of products) {
        const draft = productSales[p.id];
        if (!draft || !draft.worked) {
          return `Informe se o produto "${p.name}" foi trabalhado na ação.`;
        }
        if (draft.worked === 'Sim') {
          if (draft.quantity_sold === '' || Number(draft.quantity_sold) < 0) {
            return `Informe a quantidade vendida de "${p.name}" (pode ser 0 se não houve vendas).`;
          }
          if (draft.store_price === '' || Number(draft.store_price.replace(',', '.')) <= 0) {
            return `Informe o preço praticado na loja para "${p.name}".`;
          }
        }
      }
    }

    if (s === 3) {
      if (hadLosses === 'Sim') {
        if (cupsLost === '') return 'Informe a quantidade de copos perdidos.';
        if (lossReasons.length === 0) return 'Selecione ao menos um motivo das perdas ou avarias.';
      }
      if (toastsLeftover === 'Sim' && toastPacksLeftover === '') {
        return 'Informe quantos pacotes de torradas sobraram.';
      }
    }

    if (s === 5) {
      if (
        clientsTasted !== '' &&
        clientsBought !== '' &&
        Number(clientsBought) > Number(clientsTasted)
      ) {
        return 'Clientes que compraram após experimentar não pode ser maior que os que experimentaram.';
      }
    }

    if (s === 6) {
      if (!gondolaStatus) return 'Selecione o status do produto na gôndola/ilha.';
      if (!pdvSuppliesStatus) return 'Selecione o status geral dos insumos.';
    }

    if (s === 7) {
      if (!gondolaPhoto) return 'Anexe a foto obrigatória da gôndola ou ilha com etiqueta de preço.';
      if (!promoterPhoto) return 'Anexe a foto obrigatória da demonstradora uniformizada e balcão organizado.';
      if (requiresDamagedPhoto && damagedPhotos.length === 0) {
        return 'Como houve produtos vencidos ou estufados, anexe a foto da validade e do lote.';
      }
    }

    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    setStep((prev) => Math.min(8, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setStepError(null);
    setDuplicateWarning(null);
    setStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setDraftRestored(false);
    setUploadSessionId(createSessionId());
    setStep(1);
    setStepError(null);
    setDuplicateWarning(null);
    setSubmittedMessage(null);
    setPromoterId('');
    setStoreId('');
    setActionDate(getTodayISO());
    setEntryTime('');
    setExitTime('');
    setStoreReleaseDelay('Não');
    setStoreReleaseDelayReason('');

    const resetSales: Record<string, ProductSaleDraft> = {};
    products.forEach((p) => {
      resetSales[p.id] = {
        product_id: p.id,
        worked: '',
        quantity_sold: '',
        store_price: '',
        initial_stock: '',
        final_stock: '',
        notes: '',
      };
    });
    setProductSales(resetSales);

    setCupsInitial('');
    setBoxesInitial('');
    setCupsTasting('');
    setTubesRequeijaoUsed('');
    setTubesCheddarUsed('');
    setToastPacksStarted('');
    setHadLosses('Não');
    setCupsLost('');
    setLossReasons([]);
    setCupsRemaining('');
    setBoxesRemaining('');
    setToastsLeftover('');
    setToastPacksLeftover('');
    setSupplyToastsStatus(SUPPLY_STATUSES[0]);
    setSupplySpoonsStatus(SUPPLY_STATUSES[0]);
    setSupplyNapkinsStatus(SUPPLY_STATUSES[0]);

    setCompetitors([
      {
        id: 'comp-1',
        brand_name: '',
        product_name: '',
        related_product_id: '',
        weight_grams: '',
        shelf_price: '',
        on_promotion: '',
        declared_quantity_sold: '',
      },
    ]);
    setSulminasExposure('');
    setCompetitorNotes('');

    setClientsTasted('');
    setClientsBought('');
    setPromoterPerception('');
    setConsumerComments([]);
    setConsumerNotes('');

    setGondolaStatus('');
    setPdvSuppliesStatus('');
    setGeneralNotes('');
    setRestockRequest('');

    setGondolaPhoto(null);
    setPromoterPhoto(null);
    setCompetitorPhotos([]);
    setDamagedPhotos([]);
  };

  const uploadFileDirect = async (
    file: File,
    photoType: 'gondola' | 'promoter' | 'competitor' | 'damaged_expired',
    caption: string
  ) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
    const contentType = allowed.includes(file.type) ? file.type : 'image/jpeg';

    const urlRes = await fetch('/api/public/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: uploadSessionId,
        photoType,
        contentType,
        fileSize: file.size,
      }),
    });
    const urlData = await urlRes.json();
    if (!urlRes.ok || !urlData.signedUrl) {
      throw new Error(urlData.error || 'Falha ao preparar upload da foto.');
    }

    const putRes = await fetch(urlData.signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error('Falha ao enviar uma das fotos para o servidor de imagens.');
    }

    return {
      photo_type: photoType,
      storage_path: urlData.storagePath as string,
      caption,
    };
  };

  const handleSubmit = async (confirmDuplicate = false) => {
    for (const s of [1, 2, 3, 5, 6, 7]) {
      const err = validateStep(s);
      if (err) {
        setStep(s);
        setStepError(err);
        return;
      }
    }

    setSubmitting(true);
    setStepError(null);

    try {
      // 1. Subir fotos direto ao Supabase Storage via Signed Upload URL (evita limite de 4,5 MB da Vercel)
      setUploadStatus('Enviando fotos com segurança...');
      const uploadedPhotos: Array<{
        photo_type: 'gondola' | 'promoter' | 'competitor' | 'damaged_expired';
        storage_path: string;
        caption: string;
      }> = [];

      if (gondolaPhoto) {
        uploadedPhotos.push(
          await uploadFileDirect(gondolaPhoto.file, 'gondola', 'Gôndola / Ilha com etiqueta de preço')
        );
      }
      if (promoterPhoto) {
        uploadedPhotos.push(
          await uploadFileDirect(promoterPhoto.file, 'promoter', 'Demonstradora uniformizada e balcão')
        );
      }
      for (let i = 0; i < competitorPhotos.length; i++) {
        uploadedPhotos.push(
          await uploadFileDirect(competitorPhotos[i].file, 'competitor', `Concorrente ${i + 1}`)
        );
      }
      for (let i = 0; i < damagedPhotos.length; i++) {
        uploadedPhotos.push(
          await uploadFileDirect(
            damagedPhotos[i].file,
            'damaged_expired',
            `Avaria / Validade / Lote ${i + 1}`
          )
        );
      }

      setUploadStatus('Registrando fechamento...');

      const validCompetitors = competitors
        .filter((c) => c.brand_name.trim() && c.product_name.trim())
        .map((c) => {
          let grams: number | null = null;
          if (c.weight_grams !== '') {
            const parsedWeight = Number(String(c.weight_grams).replace(',', '.'));
            if (!Number.isNaN(parsedWeight) && parsedWeight > 0) {
              grams =
                (c.weight_unit || 'g') === 'kg'
                  ? Math.round(parsedWeight * 1000)
                  : parsedWeight;
            }
          }
          return {
            brand_name: c.brand_name.trim(),
            product_name: c.product_name.trim(),
            related_product_id: c.related_product_id || null,
            weight_grams: grams,
            shelf_price: c.shelf_price || null,
            on_promotion: c.on_promotion || null,
            declared_quantity_sold: c.declared_quantity_sold || null,
          };
        });

      const payload = {
        website,
        confirmDuplicate,
        uploadSessionId,
        promoter_id: promoterId,
        store_id: storeId,
        action_date: actionDate,
        entry_time: entryTime,
        exit_time: exitTime,
        store_release_delay: storeReleaseDelay === 'Sim',
        store_release_delay_reason: storeReleaseDelayReason,
        product_sales: products.map((p) => {
          const item = productSales[p.id];
          return {
            product_id: p.id,
            worked: item?.worked === 'Sim',
            quantity_sold: item?.worked === 'Sim' ? item.quantity_sold : null,
            store_price: item?.worked === 'Sim' ? item.store_price : null,
            initial_stock: item?.worked === 'Sim' ? item.initial_stock || null : null,
            final_stock: item?.worked === 'Sim' ? item.final_stock || null : null,
            notes: item?.notes || null,
          };
        }),
        cups_initial: cupsInitial || null,
        boxes_initial: boxesInitial || null,
        cups_tasting: cupsTasting || null,
        tubes_requeijao_used: tubesRequeijaoUsed || null,
        tubes_cheddar_used: tubesCheddarUsed || null,
        toast_packs_started: toastPacksStarted || null,
        had_losses: hadLosses === 'Sim',
        cups_lost: hadLosses === 'Sim' ? cupsLost || null : null,
        loss_reasons: hadLosses === 'Sim' ? lossReasons : [],
        cups_remaining: cupsRemaining || null,
        boxes_remaining: boxesRemaining || null,
        toasts_leftover: toastsLeftover === '' ? null : toastsLeftover === 'Sim',
        toast_packs_leftover: toastsLeftover === 'Sim' ? toastPacksLeftover || null : null,
        supply_toasts_status: supplyToastsStatus,
        supply_spoons_status: supplySpoonsStatus,
        supply_napkins_status: supplyNapkinsStatus,
        sulminas_exposure: sulminasExposure || null,
        competitor_notes: competitorNotes || null,
        competitors: validCompetitors,
        clients_tasted: clientsTasted || null,
        clients_bought_after_tasting: clientsBought || null,
        promoter_perception: promoterPerception || null,
        consumer_comments: consumerComments,
        consumer_notes: consumerNotes || null,
        gondola_status: gondolaStatus,
        pdv_supplies_status: pdvSuppliesStatus,
        general_notes: generalNotes || null,
        restock_request: restockRequest || null,
        photos: uploadedPhotos,
      };

      const res = await fetch('/api/public/closings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json();

      if (res.status === 409 && result.duplicateWarning) {
        setDuplicateWarning(result.message);
        return;
      }

      if (!res.ok) {
        setStepError(result.error || 'Não foi possível enviar o fechamento.');
        return;
      }

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setDraftRestored(false);
      setDuplicateWarning(null);
      setSubmittedMessage(
        result.message ||
          'Fechamento enviado com sucesso! Obrigado por contribuir com os resultados da SulMinas.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setStepError(
        err instanceof Error
          ? err.message
          : 'Erro de conexão ao enviar o fechamento. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
      setUploadStatus(null);
    }
  };

  if (loadingCatalog) {
    return (
      <div className="max-w-3xl mx-auto my-12 px-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-blue-700 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">Carregando formulário de fechamento...</p>
        </div>
      </div>
    );
  }

  if (catalogError) {
    return (
      <div className="max-w-2xl mx-auto my-12 px-4">
        <div className="bg-white rounded-2xl border border-red-200 p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3 text-red-700">
            <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold text-base">Não foi possível carregar o formulário</h2>
              <p className="text-sm text-slate-600 mt-1">{catalogError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadCatalog}
            className="px-4 py-2 rounded-xl bg-blue-800 text-white text-sm font-bold hover:bg-blue-900"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (submittedMessage) {
    return (
      <div className="max-w-2xl mx-auto my-10 px-4">
        <div className="bg-white rounded-3xl border border-blue-100 shadow-lg p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-extrabold text-blue-950">Fechamento Registrado!</h2>
          <p className="text-slate-700 text-base leading-relaxed">{submittedMessage}</p>
          <div className="bg-slate-50 rounded-2xl p-4 text-left text-xs text-slate-600 space-y-1 border border-slate-200">
            <p><strong>Demonstradora:</strong> {selectedPromoter?.name}</p>
            <p><strong>Loja:</strong> {selectedStore?.name}</p>
            <p><strong>Data da ação:</strong> {formatDateBR(actionDate)}</p>
            <p><strong>Total de vendas informadas:</strong> {totalUnitsDraft} unidade(s)</p>
          </div>
          <button
            type="button"
            onClick={resetForm}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-blue-800 hover:bg-blue-900 text-white font-bold text-sm shadow"
          >
            Enviar Novo Fechamento
          </button>
        </div>
      </div>
    );
  }

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* Cabeçalho do Formulário */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-5 text-white">
          <div className="flex items-center gap-2 text-blue-200 text-xs font-bold uppercase tracking-wider mb-1">
            <ClipboardCheck className="w-4 h-4" />
            <span>Área das Demonstradoras • Sem login</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
            FECHAMENTO DIÁRIO DE DEGUSTAÇÃO — SULMINAS
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-2 leading-relaxed">
            Preencha as informações ao final de cada turno, ainda dentro da loja. O prazo máximo para
            envio é de 15 minutos após o encerramento da ação. Essas informações são importantes para o
            acompanhamento de vendas, estoque, reposição e desempenho das ações.
          </p>
        </div>

        {/* Barra de Progresso */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-blue-950">
            <span>
              Etapa {step} de {STEPS.length} — {STEPS[step - 1].title}
            </span>
            <span className="text-blue-700">{progressPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="hidden sm:grid grid-cols-8 gap-1 pt-1">
            {STEPS.map((s) => (
              <div
                key={s.id}
                className={`text-[10px] text-center font-semibold truncate px-1 py-0.5 rounded ${
                  s.id === step
                    ? 'bg-blue-700 text-white'
                    : s.id < step
                      ? 'bg-blue-100 text-blue-900'
                      : 'text-slate-400'
                }`}
              >
                {s.short}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Campo Honeypot invisível anti-spam */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      {/* Aviso de rascunho restaurado */}
      {draftRestored && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span>
            <strong>Rascunho recuperado:</strong> continuando o preenchimento salvo neste aparelho (ainda não enviado).
          </span>
          <button
            type="button"
            onClick={resetForm}
            className="shrink-0 font-bold text-blue-700 hover:underline"
          >
            Limpar rascunho
          </button>
        </div>
      )}

      {/* Mensagem de erro da etapa */}
      {stepError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 text-sm font-medium flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{stepError}</span>
        </div>
      )}

      {/* Card principal da etapa */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
        {/* ==================== ETAPA 1 ==================== */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-blue-950 border-b border-slate-100 pb-2">
              Etapa 1 — Identificação da Ação
            </h2>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                1. Nome da demonstradora *
              </label>
              <select
                value={promoterId}
                onChange={(e) => setPromoterId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione seu nome...</option>
                {promoters.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                2. Rede e unidade da loja *
              </label>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione a loja...</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.chains?.name ? `[${s.chains.name}] ` : ''}
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                  3. Data da ação *
                </label>
                <input
                  type="date"
                  value={actionDate}
                  onChange={(e) => setActionDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                  4. Horário de entrada *
                </label>
                <input
                  type="time"
                  value={entryTime}
                  onChange={(e) => setEntryTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                  5. Horário de saída *
                </label>
                <input
                  type="time"
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {durationHours > 0 && (
              <div className="text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-100 rounded-xl px-3.5 py-2">
                Duração calculada da ação: <strong>{durationHours.toLocaleString('pt-BR')} hora(s)</strong>
              </div>
            )}

            <div className="pt-2 space-y-3">
              <label className="block text-xs font-bold uppercase text-slate-700">
                6. Houve atraso na liberação da loja? *
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['Não', 'Sim'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setStoreReleaseDelay(opt)}
                    className={`py-2.5 rounded-xl border text-sm font-bold transition ${
                      storeReleaseDelay === opt
                        ? 'bg-blue-800 text-white border-blue-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {storeReleaseDelay === 'Sim' && (
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                  7. Motivo do atraso *
                </label>
                <textarea
                  rows={2}
                  value={storeReleaseDelayReason}
                  onChange={(e) => setStoreReleaseDelayReason(e.target.value)}
                  placeholder="Descreva o motivo do atraso na liberação pela loja..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        )}

        {/* ==================== ETAPA 2 ==================== */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-blue-950">
                Etapa 2 — Vendas dos Produtos
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Informe as <strong>vendas informadas pelas demonstradoras</strong> (unidades). Se não houve
                venda de um produto trabalhado, informe <strong>0</strong>. Não confunda copos de
                degustação com unidades vendidas.
              </p>
            </div>

            {products.map((prod, idx) => {
              const draft = productSales[prod.id] || {
                product_id: prod.id,
                worked: '',
                quantity_sold: '',
                store_price: '',
                initial_stock: '',
                final_stock: '',
                notes: '',
              };

              return (
                <div
                  key={prod.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-blue-950">
                      PRODUTO {idx + 1} — {prod.name.toUpperCase()}
                    </h3>
                    {prod.weight_grams && (
                      <span className="text-[11px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                        {prod.weight_grams}g
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Foi trabalhado na ação? *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['Sim', 'Não'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => updateProductSale(prod.id, { worked: opt })}
                          className={`py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition ${
                            draft.worked === opt
                              ? opt === 'Sim'
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-slate-700 text-white border-slate-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {opt === 'Sim' ? 'Sim, foi trabalhado' : 'Não trabalhado'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draft.worked === 'Sim' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Quantidade vendida no dia (unidades) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={draft.quantity_sold}
                          onChange={(e) =>
                            updateProductSale(prod.id, { quantity_sold: e.target.value })
                          }
                          placeholder="Ex: 12 (ou 0)"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Preço praticado na loja (R$) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          value={draft.store_price}
                          onChange={(e) =>
                            updateProductSale(prod.id, { store_price: e.target.value })
                          }
                          placeholder="Ex: 24.90"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Estoque inicial na loja (un.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={draft.initial_stock || ''}
                          onChange={(e) =>
                            updateProductSale(prod.id, { initial_stock: e.target.value })
                          }
                          placeholder="Ex: 40"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Estoque final na loja (un.)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={draft.final_stock || ''}
                          onChange={(e) =>
                            updateProductSale(prod.id, { final_stock: e.target.value })
                          }
                          placeholder="Ex: 28"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Observações do produto (opcional)
                        </label>
                        <input
                          type="text"
                          value={draft.notes}
                          onChange={(e) => updateProductSale(prod.id, { notes: e.target.value })}
                          placeholder="Ex: Produto em ponto extra, etiqueta promocional..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="bg-blue-950 text-white rounded-2xl p-4 flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-blue-200">
                Total de unidades vendidas informadas nesta ação:
              </span>
              <span className="text-xl font-extrabold">{totalUnitsDraft} un.</span>
            </div>
          </div>
        )}

        {/* ==================== ETAPA 3 ==================== */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-blue-950">
                Etapa 3 — Estoque e Insumos
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Controle exclusivo de degustação e insumos (não se mistura com unidades vendidas).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Copos disponíveis no início
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={cupsInitial}
                  onChange={(e) => setCupsInitial(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Caixas disponíveis no início
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={boxesInitial}
                  onChange={(e) => setBoxesInitial(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  3. Copos levados para degustação
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={cupsTasting}
                  onChange={(e) => setCupsTasting(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  4. Pacotes de torradas iniciados
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={toastPacksStarted}
                  onChange={(e) => setToastPacksStarted(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bisnagas de Requeijão usadas na degustação (opcional)
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={tubesRequeijaoUsed}
                  onChange={(e) => setTubesRequeijaoUsed(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Bisnagas de Cheddar usadas na degustação (opcional)
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={tubesCheddarUsed}
                  onChange={(e) => setTubesCheddarUsed(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            {/* Perdas e Avarias */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="block text-xs font-bold uppercase text-slate-700">
                5. Houve perdas ou avarias? *
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['Não', 'Sim'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setHadLosses(opt)}
                    className={`py-2.5 rounded-xl border text-sm font-bold ${
                      hadLosses === opt
                        ? opt === 'Sim'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-blue-800 text-white border-blue-800'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              {hadLosses === 'Sim' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      6. Quantidade de copos perdidos *
                    </label>
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={cupsLost}
                      onChange={(e) => setCupsLost(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      7. Motivo das perdas * (pode marcar mais de um)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LOSS_REASONS.map((r) => {
                        const active = lossReasons.includes(r);
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => toggleLossReason(r)}
                            className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                              active
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {r}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {requiresDamagedPhoto && (
                    <div className="sm:col-span-2 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                      <span>
                        Atenção: Na Etapa 7 (Fotos), será obrigatório anexar foto da validade e do lote!
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Restantes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  8. Copos fechados restantes
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={cupsRemaining}
                  onChange={(e) => setCupsRemaining(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  9. Caixas restantes
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={boxesRemaining}
                  onChange={(e) => setBoxesRemaining(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  10. Sobraram torradas?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Sim', 'Não'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setToastsLeftover(opt)}
                      className={`py-2 rounded-xl border text-xs font-bold ${
                        toastsLeftover === opt
                          ? 'bg-blue-800 text-white border-blue-800'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              {toastsLeftover === 'Sim' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    11. Quantos pacotes de torradas sobraram? *
                  </label>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={toastPacksLeftover}
                    onChange={(e) => setToastPacksLeftover(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
              )}
            </div>

            {/* Controle de Insumos */}
            <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-blue-950">Controle de Insumos</h3>
              {[
                { label: 'Torradas', value: supplyToastsStatus, setter: setSupplyToastsStatus },
                { label: 'Colherinhas', value: supplySpoonsStatus, setter: setSupplySpoonsStatus },
                { label: 'Guardanapos', value: supplyNapkinsStatus, setter: setSupplyNapkinsStatus },
              ].map((insumo) => (
                <div key={insumo.label} className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">{insumo.label}</span>
                  <select
                    value={insumo.value}
                    onChange={(e) => insumo.setter(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {SUPPLY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== ETAPA 4 ==================== */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-blue-950">
                  Etapa 4 — Concorrência
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Registre as marcas concorrentes presentes na gôndola. Você pode adicionar mais concorrentes se necessário.
                </p>
              </div>
              <button
                type="button"
                onClick={addCompetitorRow}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar</span>
              </button>
            </div>

            {competitors.map((comp, index) => (
              <div
                key={comp.id}
                className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-amber-900">
                    {index === 0 ? 'Principal Concorrente' : `Concorrente ${index + 1} (Opcional)`}
                  </span>
                  {competitors.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCompetitorRow(comp.id)}
                      className="text-red-600 hover:text-red-800 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remover
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Marca concorrente
                    </label>
                    <input
                      type="text"
                      value={comp.brand_name}
                      onChange={(e) => updateCompetitorRow(comp.id, { brand_name: e.target.value })}
                      placeholder="Ex: Catupiry, Scala, Crioulo..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nome do produto concorrente
                    </label>
                    <input
                      type="text"
                      value={comp.product_name}
                      onChange={(e) =>
                        updateCompetitorRow(comp.id, { product_name: e.target.value })
                      }
                      placeholder="Ex: Requeijão Bisnaga Original"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Produto Roseli equivalente (para comparativo)
                    </label>
                    <select
                      value={comp.related_product_id}
                      onChange={(e) =>
                        updateCompetitorRow(comp.id, { related_product_id: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Não vincular / Outro</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Gramatura / Peso
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          value={comp.weight_grams}
                          onChange={(e) =>
                            updateCompetitorRow(comp.id, { weight_grams: e.target.value })
                          }
                          placeholder={(comp.weight_unit || 'g') === 'kg' ? 'Ex: 1.5' : 'Ex: 200'}
                          className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <select
                          aria-label="Unidade de peso"
                          value={comp.weight_unit || 'g'}
                          onChange={(e) =>
                            updateCompetitorRow(comp.id, {
                              weight_unit: e.target.value === 'kg' ? 'kg' : 'g',
                            })
                          }
                          className="w-20 shrink-0 rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm font-bold text-blue-950"
                        >
                          <option value="g">g</option>
                          <option value="kg">kg</option>
                        </select>
                      </div>
                      {comp.weight_grams !== '' &&
                        (comp.weight_unit || 'g') === 'kg' &&
                        !Number.isNaN(Number(String(comp.weight_grams).replace(',', '.'))) && (
                          <span className="text-[11px] text-blue-700 font-semibold mt-0.5 block">
                            = {Math.round(Number(String(comp.weight_grams).replace(',', '.')) * 1000).toLocaleString('pt-BR')} g
                          </span>
                        )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Preço gôndola (R$)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={comp.shelf_price}
                        onChange={(e) =>
                          updateCompetitorRow(comp.id, { shelf_price: e.target.value })
                        }
                        placeholder="Ex: 29.90"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      O concorrente estava em promoção?
                    </label>
                    <select
                      value={comp.on_promotion}
                      onChange={(e) =>
                        updateCompetitorRow(comp.id, { on_promotion: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {PROMOTION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Qtd. vendida do concorrente (opcional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={comp.declared_quantity_sold}
                      onChange={(e) =>
                        updateCompetitorRow(comp.id, { declared_quantity_sold: e.target.value })
                      }
                      placeholder="Apenas se souber"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                Como estava a exposição da SulMinas em relação aos concorrentes?
              </label>
              <select
                value={sulminasExposure}
                onChange={(e) => setSulminasExposure(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="">Selecione...</option>
                {EXPOSURE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5">
                Observações sobre a concorrência (opcional)
              </label>
              <textarea
                rows={2}
                value={competitorNotes}
                onChange={(e) => setCompetitorNotes(e.target.value)}
                placeholder="Ex: Concorrente estava com demonstradora própria, ilha na entrada..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {/* ==================== ETAPA 5 ==================== */}
        {step === 5 && (
          <div className="space-y-5">
            <h2 className="text-lg font-extrabold text-blue-950 border-b border-slate-100 pb-2">
              Etapa 5 — Degustação e Voz do Consumidor
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Quantidade de clientes que experimentaram
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={clientsTasted}
                  onChange={(e) => setClientsTasted(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Quantidade de clientes que compraram após experimentar
                </label>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={clientsBought}
                  onChange={(e) => setClientsBought(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl bg-blue-50 border border-blue-100 px-4 py-3 text-xs font-semibold text-blue-900 flex items-center justify-between">
              <span>Taxa de conversão calculada:</span>
              <span className="text-base font-extrabold text-blue-700">
                {conversionPreview !== null ? formatPercent(conversionPreview) : 'Sem dados'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                3. Percepção geral da demonstradora
              </label>
              <input
                type="text"
                value={promoterPerception}
                onChange={(e) => setPromoterPerception(e.target.value)}
                placeholder="Ex: Boa aceitação do Cheddar, público gostou da textura..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                O que os consumidores comentaram sobre os produtos? (pode marcar vários)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CONSUMER_COMMENT_OPTIONS.map((opt) => {
                  const active = consumerComments.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleComment(opt)}
                      className={`text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition flex items-center gap-2 ${
                        active
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] shrink-0 ${
                          active ? 'bg-white text-blue-700 border-white' : 'border-slate-400'
                        }`}
                      >
                        {active ? '✓' : ''}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Observações abertas dos consumidores (opcional)
              </label>
              <textarea
                rows={2}
                value={consumerNotes}
                onChange={(e) => setConsumerNotes(e.target.value)}
                placeholder="Anote comentários relevantes ouvidos durante a ação..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {/* ==================== ETAPA 6 ==================== */}
        {step === 6 && (
          <div className="space-y-5">
            <h2 className="text-lg font-extrabold text-blue-950 border-b border-slate-100 pb-2">
              Etapa 6 — Status do Produto no PDV
            </h2>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase text-slate-700">
                Status na gôndola / ilha *
              </label>
              <div className="space-y-2">
                {GONDOLA_STATUSES.map((opt) => {
                  const isRed = opt === 'Ruptura total na loja';
                  const active = gondolaStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setGondolaStatus(opt)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-semibold transition ${
                        active
                          ? isRed
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-blue-800 text-white border-blue-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase text-slate-700">
                Status geral dos insumos *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PDV_SUPPLIES_STATUSES.map((opt) => {
                  const isRed = opt === 'Reposição urgente';
                  const active = pdvSuppliesStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPdvSuppliesStatus(opt)}
                      className={`px-3 py-3 rounded-xl border text-xs sm:text-sm font-bold transition ${
                        active
                          ? isRed
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-blue-800 text-white border-blue-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {(gondolaStatus === 'Ruptura total na loja' ||
              pdvSuppliesStatus === 'Reposição urgente') && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-xs text-red-800 font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  Este envio gerará um <strong>Alerta Vermelho</strong> no painel administrativo da SulMinas.
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Solicitação de reposição (opcional)
              </label>
              <input
                type="text"
                value={restockRequest}
                onChange={(e) => setRestockRequest(e.target.value)}
                placeholder="Ex: Preciso de 2 pacotes de torradas e 1 pacote de colherinhas..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Observações gerais do PDV (opcional)
              </label>
              <textarea
                rows={3}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Informações relevantes sobre a loja, gerente, movimentação..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {/* ==================== ETAPA 7 ==================== */}
        {step === 7 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-blue-950">Etapa 7 — Fotos da Ação</h2>
              <p className="text-xs text-slate-500 mt-1">
                Você pode fotografar direto pelo celular ou escolher da galeria. As imagens são
                otimizadas automaticamente antes do envio.
              </p>
            </div>

            {compressingPhoto && (
              <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl p-3 text-xs font-semibold flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Otimizando imagem...
              </div>
            )}

            {/* Foto Obrigatória 1 */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <span className="text-xs font-extrabold uppercase text-blue-950 block">
                  1. Gôndola ou ilha com abastecimento e etiqueta de preço *
                </span>
                <span className="text-[11px] text-red-600 font-semibold">Obrigatória</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold">
                  <Camera className="w-4 h-4" />
                  <span>Usar Câmera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handleSinglePhoto(e, setGondolaPhoto)}
                    className="hidden"
                  />
                </label>
                <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">
                  <Upload className="w-4 h-4" />
                  <span>Galeria</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSinglePhoto(e, setGondolaPhoto)}
                    className="hidden"
                  />
                </label>
              </div>
              {gondolaPhoto && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gondolaPhoto.previewUrl}
                    alt="Preview gôndola"
                    className="w-full max-h-64 object-cover"
                  />
                </div>
              )}
            </div>

            {/* Foto Obrigatória 2 */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <span className="text-xs font-extrabold uppercase text-blue-950 block">
                  2. Demonstradora uniformizada e balcão organizado *
                </span>
                <span className="text-[11px] text-red-600 font-semibold">Obrigatória</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold">
                  <Camera className="w-4 h-4" />
                  <span>Usar Câmera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={(e) => handleSinglePhoto(e, setPromoterPhoto)}
                    className="hidden"
                  />
                </label>
                <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">
                  <Upload className="w-4 h-4" />
                  <span>Galeria</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSinglePhoto(e, setPromoterPhoto)}
                    className="hidden"
                  />
                </label>
              </div>
              {promoterPhoto && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={promoterPhoto.previewUrl}
                    alt="Preview demonstradora"
                    className="w-full max-h-64 object-cover"
                  />
                </div>
              )}
            </div>

            {/* Foto Opcional 1: Concorrentes */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold uppercase text-slate-800 block">
                    3. Produtos concorrentes e preços (Opcional)
                  </span>
                  <span className="text-[11px] text-slate-500">Pode enviar uma ou mais fotos</span>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold">
                  <Upload className="w-4 h-4" />
                  <span>Adicionar</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleMultiPhotos(e, setCompetitorPhotos)}
                    className="hidden"
                  />
                </label>
              </div>
              {competitorPhotos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {competitorPhotos.map((p, i) => (
                    <div key={i} className="relative rounded-xl overflow-hidden border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.previewUrl} alt="Concorrente" className="w-full h-28 object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setCompetitorPhotos((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Foto Avariados / Vencidos */}
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                requiresDamagedPhoto
                  ? 'border-red-300 bg-red-50/40'
                  : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold uppercase text-slate-800 block">
                    4. Produtos avariados, vencidos ou estufados (Validade e Lote)
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      requiresDamagedPhoto ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    {requiresDamagedPhoto
                      ? 'Obrigatória neste fechamento (motivo vencido/estufado)'
                      : 'Opcional'}
                  </span>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">
                  <Upload className="w-4 h-4" />
                  <span>Adicionar</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleMultiPhotos(e, setDamagedPhotos)}
                    className="hidden"
                  />
                </label>
              </div>
              {damagedPhotos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {damagedPhotos.map((p, i) => (
                    <div key={i} className="relative rounded-xl overflow-hidden border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.previewUrl} alt="Avaria" className="w-full h-28 object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setDamagedPhotos((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== ETAPA 8: CONFERÊNCIA ==================== */}
        {step === 8 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-blue-950">
                Resumo para Conferência
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Confira todas as informações abaixo antes de enviar o fechamento.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="font-extrabold text-blue-950 uppercase text-[11px]">Identificação</p>
                <p><strong>Demonstradora:</strong> {selectedPromoter?.name}</p>
                <p><strong>Loja:</strong> {selectedStore?.name}</p>
                <p><strong>Data:</strong> {formatDateBR(actionDate)}</p>
                <p>
                  <strong>Horário:</strong> {entryTime} às {exitTime} ({durationHours}h)
                </p>
                <p><strong>Atraso na liberação:</strong> {storeReleaseDelay}</p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="font-extrabold text-blue-950 uppercase text-[11px]">PDV & Degustação</p>
                <p><strong>Gôndola:</strong> {gondolaStatus}</p>
                <p><strong>Insumos:</strong> {pdvSuppliesStatus}</p>
                <p>
                  <strong>Experimentaram / Compraram:</strong> {clientsTasted || 'Sem dados'} /{' '}
                  {clientsBought || 'Sem dados'}
                </p>
                <p>
                  <strong>Fotos anexadas:</strong>{' '}
                  {2 + competitorPhotos.length + damagedPhotos.length} foto(s)
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-blue-950 text-white px-4 py-2 text-xs font-bold uppercase">
                Vendas informadas pelas demonstradoras — Total: {totalUnitsDraft} un.
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {products.map((p) => {
                  const d = productSales[p.id];
                  return (
                    <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{p.name}</span>
                      {d?.worked === 'Sim' ? (
                        <span className="font-bold text-blue-800">
                          {d.quantity_sold} un. • {formatCurrency(Number(d.store_price.replace(',', '.')))}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Não trabalhado</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {duplicateWarning && (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-amber-950 text-xs sm:text-sm font-semibold">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{duplicateWarning}</span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Confirmar e Enviar Mesmo Assim</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Navegação entre etapas */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              disabled={submitting}
              className="px-4 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          ) : (
            <div />
          )}

          {step < 8 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-3 rounded-xl bg-blue-800 hover:bg-blue-900 text-white font-bold text-sm shadow inline-flex items-center gap-1.5"
            >
              <span>Próxima etapa</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            !duplicateWarning && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-sm shadow-md inline-flex items-center gap-2 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{uploadStatus || 'Enviando...'}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>ENVIAR FECHAMENTO</span>
                  </>
                )}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
