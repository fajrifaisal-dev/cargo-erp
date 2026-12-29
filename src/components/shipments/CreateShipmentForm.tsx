'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Plus,
  Trash2,
  Calculator,
  Save,
  ArrowLeft,
  RotateCcw,
  Tag,
  ShieldAlert,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { Member, Shipment } from '@/types/database';
import { createShipment, updateShipment } from '@/app/actions/shipments';
import {
  checkMemberCreditLimit,
  lookupTariffForRoute,
} from '@/app/actions/pro-tariffs';
import { CreditLimitCheck } from '@/lib/pro-finance-calc';
import {
  calculateVolumetricKg,
  calculateCBM,
  formatRupiah,
} from '@/lib/utils';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import {
  INDONESIA_CITIES,
  IndonesiaCity,
} from '@/lib/indonesia-regions';
import { AiScanSttPanel, AiReviewFieldItem } from '@/components/shipments/AiScanSttPanel';
import {
  ExtractedSttData,
  matchMemberByName,
  matchRegionCity,
} from '@/lib/ai/stt-schema';

interface CreateShipmentFormProps {
  members: Member[];
  regions?: IndonesiaCity[];
  initialData?: Shipment;
  tenantPrefix?: string;
  isProPlan?: boolean;
}

interface ItemRow {
  package_type: string;
  dim_p: number;
  dim_l: number;
  dim_t: number;
  actual_kg: number;
}

const STANDARD_SERVICES = ['Reguler', 'Express', 'Charter'] as const;
const DEFAULT_ITEMS: ItemRow[] = [
  { package_type: 'Koli', dim_p: 40, dim_l: 30, dim_t: 30, actual_kg: 10 },
];

export function CreateShipmentForm({
  members,
  regions,
  initialData,
  tenantPrefix = 'GT',
  isProPlan = false,
}: CreateShipmentFormProps) {
  const router = useRouter();
  const isEdit = Boolean(initialData);
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const initialItems: ItemRow[] =
    initialData?.items && initialData.items.length > 0
      ? initialData.items.map((it) => ({
          package_type: it.package_type || 'Koli',
          dim_p: Number(it.dim_p || 0),
          dim_l: Number(it.dim_l || 0),
          dim_t: Number(it.dim_t || 0),
          actual_kg: Number(it.actual_kg || 0),
        }))
      : DEFAULT_ITEMS;

  const [receiptNumber, setReceiptNumber] = useState(
    initialData?.receipt_number || ''
  );
  const [bookingDate, setBookingDate] = useState(
    initialData?.booking_date?.slice(0, 10) || today
  );
  const [pickupDate, setPickupDate] = useState(
    initialData?.pickup_date?.slice(0, 10) ||
      initialData?.booking_date?.slice(0, 10) ||
      today
  );
  const [refNumber, setRefNumber] = useState(initialData?.ref_number || '');
  const [memberId, setMemberId] = useState(initialData?.member_id || '');

  const [senderName, setSenderName] = useState(initialData?.sender_name || '');
  const [senderPhone, setSenderPhone] = useState(
    initialData?.sender_phone || ''
  );
  const [senderAddress, setSenderAddress] = useState(
    initialData?.sender_address || ''
  );

  const [receiverName, setReceiverName] = useState(
    initialData?.receiver_name || ''
  );
  const [receiverPhone, setReceiverPhone] = useState(
    initialData?.receiver_phone || ''
  );
  const [receiverAddress, setReceiverAddress] = useState(
    initialData?.receiver_address || ''
  );

  const [originCity, setOriginCity] = useState(
    initialData?.origin_city || 'Surabaya'
  );
  const [destinationCity, setDestinationCity] = useState(
    initialData?.destination_city || 'Makassar'
  );
  const [deliveryProvince, setDeliveryProvince] = useState(
    initialData?.delivery_province ||
      (initialData ? '' : 'Sulawesi Selatan')
  );
  const [serviceType, setServiceType] = useState(
    initialData?.service_type || 'Reguler'
  );
  const [transportVia, setTransportVia] = useState(
    initialData?.transport_via || 'Laut'
  );

  const [goodsDescription, setGoodsDescription] = useState(
    initialData?.goods_description || 'General Cargo'
  );
  const [handlingInstructions, setHandlingInstructions] = useState(
    initialData?.handling_instructions || ''
  );

  const [chargeableType, setChargeableType] = useState<
    'Weight' | 'Volume' | 'Flat' | 'Borongan'
  >(initialData?.chargeable_type || 'Weight');
  const [boronganKoli, setBoronganKoli] = useState<number>(
    Number(initialData?.borongan_koli ?? 1)
  );
  const [boronganKg, setBoronganKg] = useState<number>(
    Number(initialData?.borongan_kg ?? 0)
  );
  const [ratePerUnit, setRatePerUnit] = useState<number>(
    Number(initialData?.rate_per_unit ?? 3500)
  );
  const [shippingCost, setShippingCost] = useState<number>(
    Number(initialData?.shipping_cost ?? 0)
  );
  const [packingCost, setPackingCost] = useState<number>(
    Number(initialData?.packing_cost ?? 0)
  );
  const [hasInsurance, setHasInsurance] = useState<'Tidak' | 'Ya'>(
    Number(initialData?.insurance_cost ?? 0) > 0 ? 'Ya' : 'Tidak'
  );
  const [insuranceCost, setInsuranceCost] = useState<number>(
    Number(initialData?.insurance_cost ?? 0)
  );
  const [otherCost, setOtherCost] = useState<number>(
    Number(initialData?.other_cost ?? 0)
  );
  const [taxEnabled, setTaxEnabled] = useState<boolean>(
    Number(initialData?.tax_rate ?? 0) > 0 ||
      Number(initialData?.tax_amount ?? 0) > 0
  );
  const [taxRate, setTaxRate] = useState<string>(
    Number(initialData?.tax_rate ?? 0) > 0
      ? String(initialData?.tax_rate)
      : '1.1'
  );
  const [handlingNotes, setHandlingNotes] = useState<string>(
    initialData?.handling_notes || ''
  );
  const [sttNotes, setSttNotes] = useState<string>(
    initialData?.stt_notes || ''
  );

  const [paymentType, setPaymentType] = useState<'Cash' | 'COD' | 'Invoice'>(
    initialData?.payment_type || 'Invoice'
  );
  const [paymentStatus, setPaymentStatus] = useState<'Unpaid' | 'Paid'>(
    initialData?.payment_status || 'Unpaid'
  );

  const [items, setItems] = useState<ItemRow[]>(initialItems);
  const [quickKoliCount, setQuickKoliCount] = useState<number>(
    initialItems.length
  );
  const [showAllItems, setShowAllItems] = useState(false);
  const [autoCalculate, setAutoCalculate] = useState(!isEdit);
  const [autoSaveMembers, setAutoSaveMembers] = useState(true);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftReady, setDraftReady] = useState(isEdit);
  const [aiReviewFields, setAiReviewFields] = useState<Record<string, boolean>>({});

  const clearAiReview = (field: string) => {
    setAiReviewFields((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const aiRing = (field: string) =>
    aiReviewFields[field]
      ? ' ring-2 ring-amber-400 bg-amber-50/50 border-amber-400'
      : '';

  const aiBoxRing = (field: string) =>
    aiReviewFields[field]
      ? ' rounded-xl ring-2 ring-amber-400 bg-amber-50/40 p-0.5 transition-all'
      : '';

  const aiBadge = (field: string) =>
    aiReviewFields[field] ? (
      <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold align-middle">
        Cek AI
      </span>
    ) : null;

  const handleFocusAiField = (fieldKey: string) => {
    const targetId =
      fieldKey === 'total_koli' || fieldKey === 'total_weight_kg'
        ? 'ai-field-koli_section'
        : `ai-field-${fieldKey}`;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = el.querySelector<HTMLElement>('input, select, button, textarea');
      if (focusable) focusable.focus({ preventScroll: true });
    }
  };

  const handleApplyAiExtracted = (data: ExtractedSttData) => {
    let filledCount = 0;
    const reviewItems: AiReviewFieldItem[] = [];
    const nextReviewMap: Record<string, boolean> = {};
    const activeRegions = regions && regions.length > 0 ? regions : INDONESIA_CITIES;

    const markReviewIfNeeded = (key: string, label: string) => {
      const conf = data.field_confidence?.[key];
      if (conf === 'medium' || conf === 'low') {
        nextReviewMap[key] = true;
        reviewItems.push({ key, label });
      }
    };

    if (data.ref_number) {
      setRefNumber(data.ref_number);
      filledCount++;
      markReviewIfNeeded('ref_number', 'No. Referensi / SJ');
    }
    if (data.booking_date) {
      setBookingDate(data.booking_date);
      setPickupDate(data.booking_date);
      filledCount++;
      markReviewIfNeeded('booking_date', 'Tanggal Booking');
    }

    let matchedMemberName: string | undefined;
    if (data.sender_name) {
      setSenderName(data.sender_name);
      filledCount++;
      markReviewIfNeeded('sender_name', 'Nama Pengirim');

      const matched = matchMemberByName(data.sender_name, members);
      if (matched) {
        setMemberId(matched.id);
        matchedMemberName = matched.name;
        if (!data.sender_phone && matched.phone) setSenderPhone(matched.phone);
        if (!data.sender_address && matched.address) setSenderAddress(matched.address);
      }
    }
    if (data.sender_phone) {
      setSenderPhone(data.sender_phone);
      filledCount++;
    }
    if (data.sender_address) {
      setSenderAddress(data.sender_address);
      filledCount++;
    }

    if (data.receiver_name) {
      setReceiverName(data.receiver_name);
      filledCount++;
      markReviewIfNeeded('receiver_name', 'Nama Penerima');
    }
    if (data.receiver_phone) {
      setReceiverPhone(data.receiver_phone);
      filledCount++;
    }
    if (data.receiver_address) {
      setReceiverAddress(data.receiver_address);
      filledCount++;
    }

    if (data.origin_city) {
      const matchedOrigin = matchRegionCity(data.origin_city, activeRegions);
      setOriginCity(matchedOrigin ? matchedOrigin.city : data.origin_city);
      filledCount++;
      markReviewIfNeeded('origin_city', 'Kota Asal');
    }
    if (data.destination_city) {
      const matchedDest = matchRegionCity(data.destination_city, activeRegions);
      if (matchedDest) {
        setDestinationCity(matchedDest.city);
        setDeliveryProvince(matchedDest.province);
      } else {
        setDestinationCity(data.destination_city);
      }
      filledCount++;
      markReviewIfNeeded('destination_city', 'Kota Tujuan');
    }

    if (data.goods_description) {
      setGoodsDescription(data.goods_description);
      filledCount++;
      markReviewIfNeeded('goods_description', 'Deskripsi Barang');
    }
    if (data.handling_instructions) {
      setHandlingInstructions(data.handling_instructions);
      filledCount++;
    }
    if (data.service_type) {
      setServiceType(data.service_type);
      filledCount++;
    }
    if (data.transport_via) {
      setTransportVia(data.transport_via);
      filledCount++;
    }
    if (data.payment_type) {
      setPaymentType(data.payment_type);
      filledCount++;
      markReviewIfNeeded('payment_type', 'Jenis Pembayaran');
    }
    if (data.has_insurance) {
      setHasInsurance(data.has_insurance);
      filledCount++;
    }

    if (data.items && data.items.length > 0) {
      setChargeableType('Weight');
      setItems(data.items);
      setQuickKoliCount(data.items.length);
      filledCount++;
    } else if (
      data.is_borongan ||
      (data.total_koli && data.total_koli > 0) ||
      (data.total_weight_kg && data.total_weight_kg > 0)
    ) {
      // Tanpa dimensi P x L x T -> langsung masuk mode "Borongan (Tanpa Dimensi)" dengan Total Koli & Total Berat Aktual
      setChargeableType('Borongan');
      setBoronganKoli(data.total_koli && data.total_koli > 0 ? data.total_koli : 1);
      if (data.total_weight_kg !== null && data.total_weight_kg !== undefined) {
        setBoronganKg(data.total_weight_kg);
      }
      filledCount++;
      markReviewIfNeeded('total_koli', 'Jumlah Koli');
      markReviewIfNeeded('total_weight_kg', 'Total Berat (Kg)');
    }

    setAiReviewFields(nextReviewMap);
    return {
      filledCount,
      reviewFields: reviewItems,
      matchedMemberName,
    };
  };

  const draftStorageKey = `cargo_erp_stt_draft_${tenantPrefix.toLowerCase()}`;

  // Restore cached STT draft on page reload (new STT mode only)
  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d === 'object') {
          if (typeof d.receiptNumber === 'string') setReceiptNumber(d.receiptNumber);
          if (typeof d.bookingDate === 'string' && d.bookingDate) setBookingDate(d.bookingDate);
          if (typeof d.pickupDate === 'string' && d.pickupDate) setPickupDate(d.pickupDate);
          if (typeof d.refNumber === 'string') setRefNumber(d.refNumber);
          if (typeof d.memberId === 'string') setMemberId(d.memberId);
          if (typeof d.senderName === 'string') setSenderName(d.senderName);
          if (typeof d.senderPhone === 'string') setSenderPhone(d.senderPhone);
          if (typeof d.senderAddress === 'string') setSenderAddress(d.senderAddress);
          if (typeof d.receiverName === 'string') setReceiverName(d.receiverName);
          if (typeof d.receiverPhone === 'string') setReceiverPhone(d.receiverPhone);
          if (typeof d.receiverAddress === 'string') setReceiverAddress(d.receiverAddress);
          if (typeof d.originCity === 'string' && d.originCity) setOriginCity(d.originCity);
          if (typeof d.destinationCity === 'string' && d.destinationCity) setDestinationCity(d.destinationCity);
          if (typeof d.deliveryProvince === 'string') setDeliveryProvince(d.deliveryProvince);
          if (typeof d.serviceType === 'string' && d.serviceType) setServiceType(d.serviceType);
          if (typeof d.transportVia === 'string' && d.transportVia) setTransportVia(d.transportVia);
          if (typeof d.goodsDescription === 'string') setGoodsDescription(d.goodsDescription);
          if (typeof d.handlingInstructions === 'string') setHandlingInstructions(d.handlingInstructions);
          if (['Weight', 'Volume', 'Flat', 'Borongan'].includes(d.chargeableType)) {
            setChargeableType(d.chargeableType);
          }
          if (typeof d.boronganKoli === 'number') setBoronganKoli(d.boronganKoli);
          if (typeof d.boronganKg === 'number') setBoronganKg(d.boronganKg);
          if (typeof d.ratePerUnit === 'number') setRatePerUnit(d.ratePerUnit);
          if (typeof d.shippingCost === 'number') setShippingCost(d.shippingCost);
          if (d.hasInsurance === 'Ya' || d.hasInsurance === 'Tidak') setHasInsurance(d.hasInsurance);
          if (typeof d.insuranceCost === 'number') setInsuranceCost(d.insuranceCost);
          if (typeof d.otherCost === 'number') setOtherCost(d.otherCost);
          if (typeof d.taxEnabled === 'boolean') setTaxEnabled(d.taxEnabled);
          if (typeof d.taxRate === 'string') setTaxRate(d.taxRate);
          if (typeof d.handlingNotes === 'string') setHandlingNotes(d.handlingNotes);
          if (typeof d.sttNotes === 'string') setSttNotes(d.sttNotes);
          if (['Cash', 'COD', 'Invoice'].includes(d.paymentType)) setPaymentType(d.paymentType);
          if (d.paymentStatus === 'Paid' || d.paymentStatus === 'Unpaid') setPaymentStatus(d.paymentStatus);
          if (Array.isArray(d.items)) {
            setItems(d.items);
            setQuickKoliCount(d.items.length);
          }
          if (typeof d.autoCalculate === 'boolean') setAutoCalculate(d.autoCalculate);
          if (typeof d.autoSaveMembers === 'boolean') setAutoSaveMembers(d.autoSaveMembers);
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore corrupted localStorage draft
    } finally {
      setDraftReady(true);
    }
  }, [isEdit, draftStorageKey]);

  // Persist draft automatically to localStorage (debounced 400ms)
  useEffect(() => {
    if (isEdit || !draftReady) return;
    const timer = setTimeout(() => {
      try {
        const snapshot = {
          receiptNumber,
          bookingDate,
          pickupDate,
          refNumber,
          memberId,
          senderName,
          senderPhone,
          senderAddress,
          receiverName,
          receiverPhone,
          receiverAddress,
          originCity,
          destinationCity,
          deliveryProvince,
          serviceType,
          transportVia,
          goodsDescription,
          handlingInstructions,
          chargeableType,
          boronganKoli,
          boronganKg,
          ratePerUnit,
          shippingCost,
          hasInsurance,
          insuranceCost,
          otherCost,
          taxEnabled,
          taxRate,
          handlingNotes,
          sttNotes,
          paymentType,
          paymentStatus,
          items,
          autoCalculate,
          autoSaveMembers,
        };
        window.localStorage.setItem(draftStorageKey, JSON.stringify(snapshot));
      } catch {
        // Ignore storage quota errors
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [
    isEdit,
    draftReady,
    draftStorageKey,
    receiptNumber,
    bookingDate,
    pickupDate,
    refNumber,
    memberId,
    senderName,
    senderPhone,
    senderAddress,
    receiverName,
    receiverPhone,
    receiverAddress,
    originCity,
    destinationCity,
    deliveryProvince,
    serviceType,
    transportVia,
    goodsDescription,
    handlingInstructions,
    chargeableType,
    boronganKoli,
    boronganKg,
    ratePerUnit,
    shippingCost,
    hasInsurance,
    insuranceCost,
    otherCost,
    taxEnabled,
    taxRate,
    handlingNotes,
    sttNotes,
    paymentType,
    paymentStatus,
    items,
    autoCalculate,
    autoSaveMembers,
  ]);

  // Pro-only helpers (tidak aktif di mode Standard)
  const [tariffLookupLoading, setTariffLookupLoading] = useState(false);
  const [tariffFeedback, setTariffFeedback] = useState<{
    type: 'success' | 'info';
    message: string;
  } | null>(null);
  const [creditCheck, setCreditCheck] = useState<CreditLimitCheck | null>(null);
  const [creditCheckLoading, setCreditCheckLoading] = useState(false);

  const memberOptions = useMemo(
    () =>
      members.map((m) => ({
        value: m.id,
        label: m.name,
        subLabel: `TOP: ${m.payment_term_days} hr${m.phone ? ` • ${m.phone}` : ''}`,
      })),
    [members]
  );

  const memberNameOptions = useMemo(
    () =>
      members.map((m) => ({
        value: m.name,
        label: m.name,
        subLabel: [m.phone, m.address].filter(Boolean).join(' • ') || `TOP: ${m.payment_term_days} hr`,
      })),
    [members]
  );

  const regionList = regions && regions.length > 0 ? regions : INDONESIA_CITIES;

  const cityOptions = useMemo(
    () =>
      regionList.map((c) => ({
        value: c.city,
        label: c.city,
        subLabel: c.province,
      })),
    [regionList]
  );

  const findRegionProvince = (cityName: string): string | null => {
    const target = cityName.trim().toLowerCase();
    const match = regionList.find((c) => c.city.toLowerCase() === target);
    return match ? match.province : null;
  };

  const handleReset = () => {
    setErrorMsg(null);
    setReceiptNumber(initialData?.receipt_number || '');
    setBookingDate(initialData?.booking_date?.slice(0, 10) || today);
    setPickupDate(
      initialData?.pickup_date?.slice(0, 10) ||
        initialData?.booking_date?.slice(0, 10) ||
        today
    );
    setRefNumber(initialData?.ref_number || '');
    setMemberId(initialData?.member_id || '');
    setSenderName(initialData?.sender_name || '');
    setSenderPhone(initialData?.sender_phone || '');
    setSenderAddress(initialData?.sender_address || '');
    setReceiverName(initialData?.receiver_name || '');
    setReceiverPhone(initialData?.receiver_phone || '');
    setReceiverAddress(initialData?.receiver_address || '');
    setOriginCity(initialData?.origin_city || 'Surabaya');
    setDestinationCity(initialData?.destination_city || 'Makassar');
    setDeliveryProvince(
      initialData?.delivery_province || (initialData ? '' : 'Sulawesi Selatan')
    );
    setServiceType(initialData?.service_type || 'Reguler');
    setTransportVia(initialData?.transport_via || 'Laut');
    setGoodsDescription(initialData?.goods_description || 'General Cargo');
    setHandlingInstructions(initialData?.handling_instructions || '');
    setChargeableType(initialData?.chargeable_type || 'Weight');
    setBoronganKoli(Number(initialData?.borongan_koli ?? 1));
    setBoronganKg(Number(initialData?.borongan_kg ?? 0));
    setRatePerUnit(Number(initialData?.rate_per_unit ?? 3500));
    setShippingCost(Number(initialData?.shipping_cost ?? 0));
    setPackingCost(Number(initialData?.packing_cost ?? 0));
    const ins = Number(initialData?.insurance_cost ?? 0);
    setHasInsurance(ins > 0 ? 'Ya' : 'Tidak');
    setInsuranceCost(ins);
    setOtherCost(Number(initialData?.other_cost ?? 0));
    setTaxEnabled(
      Number(initialData?.tax_rate ?? 0) > 0 ||
        Number(initialData?.tax_amount ?? 0) > 0
    );
    setTaxRate(
      Number(initialData?.tax_rate ?? 0) > 0
        ? String(initialData?.tax_rate)
        : '1.1'
    );
    setHandlingNotes(initialData?.handling_notes || '');
    setSttNotes(initialData?.stt_notes || '');
    setPaymentType(initialData?.payment_type || 'Invoice');
    setPaymentStatus(initialData?.payment_status || 'Unpaid');
    setItems(initialItems);
    setQuickKoliCount(initialItems.length);
    setShowAllItems(false);
    setAutoCalculate(!isEdit);
    setDraftRestored(false);
    if (!isEdit) {
      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
    }
  };

  const handleMemberChange = (id: string) => {
    setMemberId(id);
    const selected = members.find((m) => m.id === id);
    if (selected) {
      setSenderName(selected.name);
      if (selected.phone) setSenderPhone(selected.phone);
      if (selected.address) setSenderAddress(selected.address);
      setPaymentType('Invoice');
      setPaymentStatus('Unpaid');
    }
  };

  const handleSenderSelect = (nameVal: string) => {
    setSenderName(nameVal);
    const matched = members.find(
      (m) => m.name.trim().toLowerCase() === nameVal.trim().toLowerCase()
    );
    if (matched) {
      if (matched.phone) setSenderPhone(matched.phone);
      if (matched.address) setSenderAddress(matched.address);
      if (!memberId) {
        setMemberId(matched.id);
      }
    }
  };

  const handleReceiverSelect = (nameVal: string) => {
    setReceiverName(nameVal);
    const matched = members.find(
      (m) => m.name.trim().toLowerCase() === nameVal.trim().toLowerCase()
    );
    if (matched) {
      if (matched.phone) setReceiverPhone(matched.phone);
      if (matched.address) setReceiverAddress(matched.address);
    }
  };

  const applyQuickKoliCount = () => {
    const target = Math.max(1, Math.min(2000, Math.round(quickKoliCount || 1)));
    setQuickKoliCount(target);
    if (target === items.length) return;

    if (target < items.length) {
      setItems(items.slice(0, target));
      return;
    }

    const template = items[0] || {
      package_type: 'Koli',
      dim_p: 0,
      dim_l: 0,
      dim_t: 0,
      actual_kg: 0,
    };
    const extra: ItemRow[] = Array.from(
      { length: target - items.length },
      () => ({ ...template })
    );
    setItems([...items, ...extra]);
  };

  const cloneFirstItemToAll = () => {
    if (items.length <= 1) return;
    const first = items[0];
    setItems(items.map(() => ({ ...first })));
  };

  const addItemRow = () => {
    const next = [
      ...items,
      { package_type: 'Koli', dim_p: 0, dim_l: 0, dim_t: 0, actual_kg: 0 },
    ];
    setItems(next);
    setQuickKoliCount(next.length);
  };

  const removeItemRow = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    setItems(next);
    setQuickKoliCount(next.length);
  };

  const clearAllItems = () => {
    setItems([]);
    setQuickKoliCount(0);
    setShowAllItems(false);
  };

  const updateItemRow = (
    index: number,
    field: keyof ItemRow,
    value: string | number
  ) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    setItems(updated);
  };

  const totalActualKg = items.reduce(
    (sum, it) => sum + Number(it.actual_kg || 0),
    0
  );
  const totalVolumetricKg = items.reduce(
    (sum, it) =>
      sum +
      calculateVolumetricKg(
        Number(it.dim_p),
        Number(it.dim_l),
        Number(it.dim_t)
      ),
    0
  );
  const totalCBM = items.reduce(
    (sum, it) =>
      sum + calculateCBM(Number(it.dim_p), Number(it.dim_l), Number(it.dim_t)),
    0
  );

  const chargeableWeight = Math.max(totalActualKg, totalVolumetricKg);

  const suggestedShipping = useMemo(() => {
    if (chargeableType === 'Borongan') {
      return {
        cost: Number(shippingCost || 0),
        formula: `Borongan (${boronganKoli} Koli • ${boronganKg} Kg)`,
      };
    }
    if (chargeableType === 'Weight') {
      const units = Math.ceil(chargeableWeight);
      return {
        cost: units * ratePerUnit,
        formula: `${units} Kg × ${formatRupiah(ratePerUnit)}`,
      };
    }
    if (chargeableType === 'Volume') {
      const units = Number(totalCBM.toFixed(2));
      return {
        cost: Math.round(units * ratePerUnit),
        formula: `${units} CBM × ${formatRupiah(ratePerUnit)}`,
      };
    }
    return {
      cost: items.length * ratePerUnit,
      formula: `${items.length} Koli × ${formatRupiah(ratePerUnit)}`,
    };
  }, [
    chargeableType,
    chargeableWeight,
    totalCBM,
    items.length,
    ratePerUnit,
    shippingCost,
    boronganKoli,
    boronganKg,
  ]);

  useEffect(() => {
    if (autoCalculate && chargeableType !== 'Borongan') {
      setShippingCost(suggestedShipping.cost);
    }
  }, [autoCalculate, chargeableType, suggestedShipping.cost]);

  const applySuggestedCost = () => {
    setAutoCalculate(true);
    setShippingCost(suggestedShipping.cost);
  };

  const effectiveInsuranceCost =
    hasInsurance === 'Ya' ? Number(insuranceCost || 0) : 0;

  const parsedTaxRate = taxEnabled
    ? Math.min(100, Math.max(0, parseFloat(taxRate.replace(',', '.')) || 0))
    : 0;

  const subtotalBill =
    Number(shippingCost || 0) +
    Number(packingCost || 0) +
    effectiveInsuranceCost +
    Number(otherCost || 0);

  const taxAmount =
    parsedTaxRate > 0 ? Math.round((subtotalBill * parsedTaxRate) / 100) : 0;

  const totalBill = subtotalBill + taxAmount;

  /* Khusus Mode Pro: cek limit piutang member secara live saat memilih member & tipe pembayaran Invoice */
  useEffect(() => {
    if (!isProPlan || !memberId || paymentType !== 'Invoice') {
      setCreditCheck(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCreditCheckLoading(true);
      try {
        const res = await checkMemberCreditLimit(memberId, totalBill);
        if (!cancelled) setCreditCheck(res);
      } catch {
        if (!cancelled) setCreditCheck(null);
      } finally {
        if (!cancelled) setCreditCheckLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isProPlan, memberId, paymentType, totalBill]);

  /* Khusus Mode Pro: ambil tarif rute terbaik (khusus member dulu, lalu umum) dan terapkan ke Tarif Satuan */
  const handleApplyMasterTariff = async () => {
    if (!isProPlan) return;
    if (!originCity.trim() || !destinationCity.trim()) {
      setTariffFeedback({
        type: 'info',
        message: 'Isi Kota Asal dan Kota Tujuan terlebih dahulu.',
      });
      return;
    }
    setTariffLookupLoading(true);
    setTariffFeedback(null);
    try {
      const match = await lookupTariffForRoute({
        origin_city: originCity,
        destination_city: destinationCity,
        member_id: memberId || null,
      });
      if (!match) {
        setTariffFeedback({
          type: 'info',
          message: `Belum ada Master Tarif untuk rute ${originCity} → ${destinationCity}.`,
        });
        return;
      }
      const nextRate =
        chargeableType === 'Volume' && Number(match.rate_per_cbm) > 0
          ? Number(match.rate_per_cbm)
          : Number(match.rate_per_kg);
      if (nextRate > 0) {
        setRatePerUnit(nextRate);
        setAutoCalculate(true);
      }
      const scopeLabel = match.member
        ? `Tarif Khusus ${match.member.name}`
        : 'Tarif Umum';
      setTariffFeedback({
        type: 'success',
        message: `${scopeLabel} diterapkan: ${formatRupiah(nextRate)}/${
          chargeableType === 'Volume' ? 'CBM' : 'Kg'
        }${match.min_charge_kg > 0 ? ` • Min ${match.min_charge_kg} Kg` : ''}`,
      });
    } catch {
      setTariffFeedback({
        type: 'info',
        message: 'Gagal memuat Master Tarif. Coba lagi.',
      });
    } finally {
      setTariffLookupLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!senderName.trim()) {
      setErrorMsg('Nama pengirim wajib diisi');
      return;
    }
    if (!receiverName.trim()) {
      setErrorMsg('Nama penerima wajib diisi');
      return;
    }
    if (!destinationCity.trim()) {
      setErrorMsg('Kota tujuan pengiriman wajib diisi');
      return;
    }

    const payload = {
      receipt_number: receiptNumber.trim() || undefined,
      member_id: memberId || null,
      booking_date: bookingDate,
      pickup_date: pickupDate || bookingDate,
      ref_number: refNumber.trim() || undefined,

      sender_name: senderName.trim(),
      sender_phone: senderPhone.trim() || undefined,
      sender_address: senderAddress.trim() || undefined,

      receiver_name: receiverName.trim(),
      receiver_phone: receiverPhone.trim() || undefined,
      receiver_address: receiverAddress.trim() || undefined,

      origin_city: originCity.trim(),
      destination_city: destinationCity.trim(),
      delivery_province: deliveryProvince.trim() || undefined,
      service_type: serviceType,
      transport_via: transportVia,

      goods_description: goodsDescription.trim(),
      handling_instructions: handlingInstructions.trim() || undefined,

      chargeable_type: chargeableType,
      borongan_koli: chargeableType === 'Borongan' ? Number(boronganKoli || 0) : 0,
      borongan_kg: chargeableType === 'Borongan' ? Number(boronganKg || 0) : 0,
      rate_per_unit: chargeableType === 'Borongan' ? Number(shippingCost || 0) : Number(ratePerUnit || 0),
      shipping_cost: Number(shippingCost || 0),
      packing_cost: Number(packingCost || 0),
      insurance_cost: effectiveInsuranceCost,
      other_cost: Number(otherCost || 0),
      tax_rate: parsedTaxRate,
      handling_notes: handlingNotes.trim() || undefined,
      stt_notes: sttNotes.trim() || undefined,

      payment_type: paymentType,
      payment_status: paymentStatus,
      auto_save_members: autoSaveMembers,

      items:
        chargeableType === 'Borongan'
          ? []
          : items.map((it) => ({
              package_type: it.package_type,
              dim_p: Number(it.dim_p || 0),
              dim_l: Number(it.dim_l || 0),
              dim_t: Number(it.dim_t || 0),
              actual_kg: Number(it.actual_kg || 0),
            })),
    };

    startTransition(async () => {
      try {
        if (isEdit && initialData) {
          await updateShipment(initialData.id, payload);
          router.push(`/shipments/${initialData.id}`);
        } else {
          const created = await createShipment(payload);
          try {
            window.localStorage.removeItem(draftStorageKey);
          } catch {
            // ignore
          }
          router.push(`/shipments/${created.id}`);
        }
        router.refresh();
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan STT');
      }
    });
  };

  const inputCls =
    'w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-brand transition-colors';

  const hasLegacyService =
    Boolean(serviceType) &&
    !STANDARD_SERVICES.includes(
      serviceType as (typeof STANDARD_SERVICES)[number]
    );

  return (
    <form onSubmit={handleSubmit} className="space-y-5 text-xs">
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
          {errorMsg}
        </div>
      )}

      {!isEdit && draftRestored && (
        <div className="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            Draft pengisian STT sebelumnya dipulihkan otomatis.
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-bold underline hover:text-blue-950"
          >
            Hapus Draft &amp; Mulai Baru
          </button>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-3xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href={isEdit && initialData ? `/shipments/${initialData.id}` : '/shipments'}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="font-bold text-sm text-gray-900">
              {isEdit && initialData
                ? `Edit Resi STT #${initialData.receipt_number}`
                : 'Form Input STT / Resi Operasional'}
            </div>
            <div className="text-[11px] text-slate-500">
              Isi data booking, pickup, pengirim, penerima, rincian koli, dan tarif ekspedisi.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={isPending}
            className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200 font-semibold transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-1.5 px-5 h-9 rounded-xl bg-brand font-bold transition-colors shadow-sm disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {isPending
                ? 'Menyimpan...'
                : isEdit
                ? 'Update Resi STT'
                : 'Simpan Resi STT'}
            </span>
          </button>
        </div>
      </div>

      {/* AI Magic STT Panel (Scan Foto Surat Jalan / Paste WA — AI Beta) */}
      {!isEdit && (
        <AiScanSttPanel
          isProPlan={isProPlan}
          onApplyExtracted={handleApplyAiExtracted}
          onFocusField={handleFocusAiField}
        />
      )}

      {/* Section 1 */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="font-bold text-brand uppercase tracking-wider text-xs pb-2 border-b border-slate-100">
          1. Identitas Dokumen & Member Langganan
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              No. Resi / STT
            </label>
            <input
              type="text"
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              placeholder={`Auto: ${tenantPrefix}-0001`}
              className={`${inputCls} font-mono`}
            />
          </div>

          <div id="ai-field-booking_date" className="scroll-mt-24">
            <label className="block text-slate-600 font-semibold mb-1">
              Tanggal Booking *{aiBadge('booking_date')}
            </label>
            <input
              type="date"
              value={bookingDate}
              onChange={(e) => {
                setBookingDate(e.target.value);
                clearAiReview('booking_date');
              }}
              className={`${inputCls}${aiRing('booking_date')}`}
              required
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Tanggal Pickup *
            </label>
            <input
              type="date"
              value={pickupDate}
              onChange={(e) => setPickupDate(e.target.value)}
              className={inputCls}
              required
            />
          </div>

          <div id="ai-field-ref_number" className="scroll-mt-24">
            <label className="block text-slate-600 font-semibold mb-1">
              REF / No. Surat Jalan{aiBadge('ref_number')}
            </label>
            <input
              type="text"
              value={refNumber}
              onChange={(e) => {
                setRefNumber(e.target.value);
                clearAiReview('ref_number');
              }}
              placeholder="Contoh: SJ-2026/04/102"
              className={`${inputCls} font-mono${aiRing('ref_number')}`}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Member Corporate / Shipper
            </label>
            <SearchableSelect
              options={memberOptions}
              value={memberId}
              onChange={handleMemberChange}
              placeholder="-- Pilih Member / Non-Member --"
              searchPlaceholder="Cari nama atau telp member..."
              emptyOptionLabel="-- Non-Member (Umum / Tunai) --"
            />
          </div>
        </div>
      </div>

      {/* Section 2 & 3 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-sm min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="font-bold text-gray-900 uppercase tracking-wider text-xs">
              2. Pihak Pengirim (Shipper)
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              Cari Master Member atau ketik baru
            </span>
          </div>
          <div id="ai-field-sender_name" className="scroll-mt-24">
            <label className="block text-slate-600 font-semibold mb-1">
              Pelanggan / Pengirim *{aiBadge('sender_name')}
            </label>
            <div className={aiBoxRing('sender_name')}>
              <SearchableSelect
                options={memberNameOptions}
                value={senderName}
                onChange={(val) => {
                  handleSenderSelect(val);
                  clearAiReview('sender_name');
                }}
                placeholder="Pilih dari Master Member atau ketik nama baru..."
                searchPlaceholder="Cari nama member atau ketik nama baru..."
                allowCustom
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Telpon Pengirim
              </label>
              <input
                type="text"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="6281xxxx"
                className={inputCls}
              />
            </div>
            <div id="ai-field-origin_city" className="scroll-mt-24">
              <label className="block text-slate-600 font-semibold mb-1">
                Kota Asal *{aiBadge('origin_city')}
              </label>
              <div className={aiBoxRing('origin_city')}>
                <SearchableSelect
                  options={cityOptions}
                  value={originCity}
                  onChange={(val) => {
                    setOriginCity(val);
                    clearAiReview('origin_city');
                  }}
                  placeholder="Pilih Kota Asal"
                  searchPlaceholder="Cari kota/kabupaten asal..."
                  allowCustom
                />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Origin / Alamat Lengkap Pengirim
            </label>
            <textarea
              rows={2}
              value={senderAddress}
              onChange={(e) => setSenderAddress(e.target.value)}
              placeholder="Alamat asal penjemputan / gudang..."
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:bg-white focus:border-brand"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="font-bold text-gray-900 uppercase tracking-wider text-xs">
              3. Pihak Penerima (Consignee)
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSaveMembers}
                onChange={(e) => setAutoSaveMembers(e.target.checked)}
                className="rounded border-slate-300 text-brand"
              />
              <span>Auto-simpan nama baru ke Member</span>
            </label>
          </div>
          <div id="ai-field-receiver_name" className="scroll-mt-24">
            <label className="block text-slate-600 font-semibold mb-1">
              Penerima *{aiBadge('receiver_name')}
            </label>
            <div className={aiBoxRing('receiver_name')}>
              <SearchableSelect
                options={memberNameOptions}
                value={receiverName}
                onChange={(val) => {
                  handleReceiverSelect(val);
                  clearAiReview('receiver_name');
                }}
                placeholder="Pilih dari Master Member atau ketik nama baru..."
                searchPlaceholder="Cari nama member atau ketik nama baru..."
                allowCustom
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Telpon Penerima
              </label>
              <input
                type="text"
                value={receiverPhone}
                onChange={(e) => setReceiverPhone(e.target.value)}
                placeholder="6281xxxx"
                className={inputCls}
              />
            </div>
            <div id="ai-field-destination_city" className="scroll-mt-24">
              <label className="block text-slate-600 font-semibold mb-1">
                Kota Tujuan *{aiBadge('destination_city')}
              </label>
              <div className={aiBoxRing('destination_city')}>
                <SearchableSelect
                  options={cityOptions}
                  value={destinationCity}
                  onChange={(nextCity) => {
                    setDestinationCity(nextCity);
                    clearAiReview('destination_city');
                    const prov = findRegionProvince(nextCity);
                    if (prov) setDeliveryProvince(prov);
                  }}
                  placeholder="Pilih Kota Tujuan"
                  searchPlaceholder="Cari kota/kabupaten tujuan..."
                  allowCustom
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Delivery Province
              </label>
              <input
                type="text"
                value={deliveryProvince}
                onChange={(e) => setDeliveryProvince(e.target.value)}
                placeholder="Sulawesi Selatan..."
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Destination / Alamat Lengkap Penerima
            </label>
            <textarea
              rows={2}
              value={receiverAddress}
              onChange={(e) => setReceiverAddress(e.target.value)}
              placeholder="Alamat lengkap penerima di kota tujuan..."
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:bg-white focus:border-brand"
            />
          </div>
        </div>
      </div>

      {/* Section 4 */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="font-bold text-gray-900 uppercase tracking-wider text-xs pb-2 border-b border-slate-100">
          4. Layanan, Moda & Keterangan Barang
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Layanan *
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className={inputCls}
              required
            >
              {hasLegacyService && (
                <option value={serviceType}>{serviceType}</option>
              )}
              <option value="Reguler">Reguler</option>
              <option value="Express">Express</option>
              <option value="Charter">Charter</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Via (Moda Transport) *
            </label>
            <select
              value={transportVia}
              onChange={(e) => setTransportVia(e.target.value)}
              className={inputCls}
              required
            >
              <option value="Laut">Laut (Kapal / Breakbulk)</option>
              <option value="Darat">Darat (Truk / Fuso / Tronton)</option>
              <option value="Udara">Udara</option>
              <option value="Container">Container</option>
            </select>
          </div>

          <div id="ai-field-goods_description" className="scroll-mt-24">
            <label className="block text-slate-600 font-semibold mb-1">
              Keterangan Isi Barang *{aiBadge('goods_description')}
            </label>
            <input
              type="text"
              value={goodsDescription}
              onChange={(e) => {
                setGoodsDescription(e.target.value);
                clearAiReview('goods_description');
              }}
              placeholder="Contoh: Sparepart Mesin, Pakaian..."
              className={`${inputCls}${aiRing('goods_description')}`}
              required
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Keterangan / Packing & Catatan
            </label>
            <input
              type="text"
              value={handlingInstructions}
              onChange={(e) => setHandlingInstructions(e.target.value)}
              placeholder="Packing kayu / Jangan dibanting"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Section 5: Multi-Item Koli / Mode Borongan */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div
            id="ai-field-koli_section"
            className={`scroll-mt-24 flex flex-wrap items-center gap-2${
              aiReviewFields['total_koli'] || aiReviewFields['total_weight_kg']
                ? ' rounded-xl bg-amber-50 border border-amber-300 px-2.5 py-1.5'
                : ''
            }`}
          >
            <span className="font-bold text-brand uppercase tracking-wider text-xs">
              5. Jumlah Koli &amp; {chargeableType === 'Borongan' ? 'Ringkasan Borongan' : 'Rincian Ukuran Paket'}
              {aiBadge('total_koli') || aiBadge('total_weight_kg')}
            </span>
            {chargeableType !== 'Borongan' && (
              <span className="text-[11px] text-slate-500 font-mono">
                [Formula: (P × L × T) / 4000 = Volumetrik Kg]
              </span>
            )}
          </div>

          {/* Pemilih Cepat Tipe Hitung: Berat / Volume / Borongan */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            {(
              [
                { value: 'Weight', label: 'Berat (Kg)' },
                { value: 'Volume', label: 'Kubikasi (CBM)' },
                { value: 'Borongan', label: 'Borongan (Tanpa Dimensi)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setChargeableType(opt.value);
                  if (opt.value === 'Borongan') {
                    setAutoCalculate(false);
                  }
                }}
                className={`px-3 h-7 rounded-lg text-[11px] font-bold transition-colors ${
                  chargeableType === opt.value
                    ? opt.value === 'Borongan'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'bg-brand text-white shadow-sm'
                    : 'text-slate-600 hover:text-gray-900 hover:bg-white/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {chargeableType === 'Borongan' ? (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              Mode Borongan: Langsung isi Jumlah Koli &amp; Total Berat (Kg) di sini, lalu isi Harga Borongan di Bagian 6.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 ml-auto">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
              <span className="text-[11px] text-slate-600 font-semibold">
                Jumlah Koli:
              </span>
              <input
                type="number"
                min="1"
                max="2000"
                value={quickKoliCount}
                onChange={(e) =>
                  setQuickKoliCount(parseInt(e.target.value, 10) || 1)
                }
                className="w-16 h-6 px-1.5 bg-white border border-slate-200 rounded-lg text-center font-bold text-gray-900 tabular-nums"
              />
              <button
                type="button"
                onClick={applyQuickKoliCount}
                className="px-2 h-6 rounded-lg bg-slate-200 hover:bg-slate-300 text-gray-800 text-[11px] font-bold transition-colors"
              >
                Set
              </button>
            </div>

            {items.length > 1 && (
              <button
                type="button"
                onClick={cloneFirstItemToAll}
                title="Salin kemasan, dimensi, dan berat Koli #1 ke semua koli"
                className="px-2.5 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200 text-[11px] font-semibold transition-colors"
              >
                Samakan Koli #1 ke Semua
              </button>
            )}

            <button
              type="button"
              onClick={addItemRow}
              className="flex items-center gap-1 px-3 h-8 rounded-xl bg-brand-soft text-brand border border-brand-soft font-bold text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Koli</span>
            </button>

            {items.length > 0 && (
              <button
                type="button"
                onClick={clearAllItems}
                title="Hapus semua baris koli & ukuran paket"
                className="flex items-center gap-1 px-3 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Semua</span>
              </button>
            )}
          </div>
          )}
        </div>

        {chargeableType === 'Borongan' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-amber-50/50 border border-amber-200/80 rounded-2xl p-4">
            <div className="min-w-0">
              <label className="block text-slate-700 font-bold mb-1">
                Jumlah Koli (Borongan) *
              </label>
              <input
                type="number"
                min={1}
                value={boronganKoli || ''}
                onChange={(e) =>
                  setBoronganKoli(Math.max(1, parseInt(e.target.value, 10) || 1))
                }
                placeholder="Contoh: 15"
                className={`${inputCls} bg-white font-bold tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className="block text-slate-700 font-bold mb-1">
                Total Berat Aktual (Kg)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={boronganKg || ''}
                onChange={(e) => setBoronganKg(parseFloat(e.target.value) || 0)}
                placeholder="Contoh: 450"
                className={`${inputCls} bg-white font-bold tabular-nums`}
              />
            </div>
          </div>
        ) : (
        <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-2.5 px-2.5 w-12 text-center">Koli #</th>
                <th className="py-2.5 px-2.5 w-28">Kemasan</th>
                <th className="py-2.5 px-2.5 w-24">P (cm)</th>
                <th className="py-2.5 px-2.5 w-24">L (cm)</th>
                <th className="py-2.5 px-2.5 w-24">T (cm)</th>
                <th className="py-2.5 px-2.5 w-28">Aktual (Kg)</th>
                <th className="py-2.5 px-2.5 w-28">Vol. (Kg)</th>
                <th className="py-2.5 px-2.5 w-28">Vol. (CBM)</th>
                <th className="py-2.5 px-2.5 w-12 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-6 text-center text-slate-400 text-xs"
                  >
                    Semua baris koli sudah dihapus. Klik &ldquo;Tambah Koli&rdquo; atau masukkan Jumlah Koli lalu klik &ldquo;Set&rdquo;.
                  </td>
                </tr>
              ) : (
                (showAllItems ? items : items.slice(0, 25)).map((row, idx) => {
                const volKg = calculateVolumetricKg(
                  row.dim_p,
                  row.dim_l,
                  row.dim_t
                );
                const cbm = calculateCBM(row.dim_p, row.dim_l, row.dim_t);

                return (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="py-2 px-2.5 text-center text-slate-500 font-bold">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-2">
                      <select
                        value={row.package_type}
                        onChange={(e) =>
                          updateItemRow(idx, 'package_type', e.target.value)
                        }
                        className="w-full h-8 px-2 bg-slate-50 border border-slate-200 rounded-xl text-gray-900"
                      >
                        <option value="Koli">Koli</option>
                        <option value="Dus">Dus</option>
                        <option value="Peti">Peti Kayu</option>
                        <option value="Karung">Karung</option>
                        <option value="Roll">Roll</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.dim_p || ''}
                        onChange={(e) =>
                          updateItemRow(
                            idx,
                            'dim_p',
                            parseFloat(e.target.value) || 0
                          )
                        }
                        placeholder="0"
                        className="w-full h-8 px-2 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.dim_l || ''}
                        onChange={(e) =>
                          updateItemRow(
                            idx,
                            'dim_l',
                            parseFloat(e.target.value) || 0
                          )
                        }
                        placeholder="0"
                        className="w-full h-8 px-2 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.dim_t || ''}
                        onChange={(e) =>
                          updateItemRow(
                            idx,
                            'dim_t',
                            parseFloat(e.target.value) || 0
                          )
                        }
                        placeholder="0"
                        className="w-full h-8 px-2 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.actual_kg || ''}
                        onChange={(e) =>
                          updateItemRow(
                            idx,
                            'actual_kg',
                            parseFloat(e.target.value) || 0
                          )
                        }
                        placeholder="0"
                        className="w-full h-8 px-2 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 font-bold tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-2.5 text-gray-700 tabular-nums">
                      {volKg} Kg
                    </td>
                    <td className="py-2 px-2.5 text-slate-500 tabular-nums">
                      {cbm} CBM
                    </td>
                    <td className="py-2 px-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>

        {items.length > 25 && (
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
            <span>
              {showAllItems
                ? `Menampilkan seluruh ${items.length} baris koli.`
                : `Menampilkan 25 dari ${items.length} koli agar form tetap ringan. Seluruh ${items.length} koli tetap dihitung & disimpan.`}
            </span>
            <button
              type="button"
              onClick={() => setShowAllItems((prev) => !prev)}
              className="font-bold underline"
            >
              {showAllItems ? 'Ringkas ke 25 baris' : `Tampilkan semua (${items.length})`}
            </button>
          </div>
        )}

        {/* Summary Box */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500">Total Koli: </span>
              <span className="font-bold text-gray-900">{items.length}</span>
            </div>
            <div>
              <span className="text-slate-500">Berat Aktual: </span>
              <span className="font-bold text-gray-900">{totalActualKg} Kg</span>
            </div>
            <div>
              <span className="text-slate-500">Berat Volumetrik: </span>
              <span className="font-bold text-gray-900">
                {totalVolumetricKg.toFixed(1)} Kg
              </span>
            </div>
            <div>
              <span className="text-slate-500">Kubikasi: </span>
              <span className="font-bold text-gray-900">
                {totalCBM.toFixed(3)} CBM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-600 text-xs font-semibold">
              Berat Ditagih (Max):
            </span>
            <span className="px-3 py-1 rounded-xl bg-brand-soft border border-brand-soft text-brand font-bold text-xs tabular-nums">
              {chargeableWeight.toFixed(1)} Kg
            </span>
          </div>
        </div>
        </>
        )}
      </div>

      {/* Section 6: Billing */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <div className="font-bold text-gray-900 uppercase tracking-wider text-xs">
              6. Asuransi, Biaya & Tipe Pembayaran
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Kalkulasi otomatis: <span className="font-mono font-semibold text-gray-700">{suggestedShipping.formula} = {formatRupiah(suggestedShipping.cost)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isProPlan && chargeableType !== 'Borongan' && (
              <button
                type="button"
                onClick={handleApplyMasterTariff}
                disabled={tariffLookupLoading}
                className="flex items-center gap-1.5 px-3 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold transition-colors disabled:opacity-50"
              >
                {tariffLookupLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Tag className="w-3.5 h-3.5" />
                )}
                <span>Terapkan Master Tarif</span>
              </button>
            )}
            {chargeableType !== 'Borongan' && (
              <>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCalculate}
                    onChange={(e) => setAutoCalculate(e.target.checked)}
                    className="rounded border-slate-300 text-brand"
                  />
                  <span>Auto Hitung Ongkir</span>
                </label>
                <button
                  type="button"
                  onClick={applySuggestedCost}
                  className="flex items-center gap-1.5 px-3 h-8 rounded-xl bg-brand-soft text-brand border border-brand-soft text-xs font-bold"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Hitung Ulang</span>
                </button>
              </>
            )}
          </div>
        </div>

        {isProPlan && tariffFeedback && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
              tariffFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <span>{tariffFeedback.message}</span>
            <button
              type="button"
              onClick={() => setTariffFeedback(null)}
              className="text-[11px] font-bold underline"
            >
              Tutup
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Dasar Tarif
            </label>
            <select
              value={chargeableType}
              onChange={(e) => {
                const next = e.target.value as 'Weight' | 'Volume' | 'Flat' | 'Borongan';
                setChargeableType(next);
                if (next === 'Borongan') setAutoCalculate(false);
              }}
              className={inputCls}
            >
              <option value="Weight">Per Kg (Weight)</option>
              <option value="Volume">Per CBM (Kubikasi / Volume)</option>
              <option value="Flat">Per Koli (Flat)</option>
              <option value="Borongan">Borongan (Koli &amp; Kg Tanpa Dimensi)</option>
            </select>
          </div>

          {chargeableType !== 'Borongan' && (
            <div className="min-w-0">
              <label className="block text-slate-600 font-semibold mb-1">
                Tarif Satuan (Rp)
              </label>
              <input
                type="number"
                value={ratePerUnit || ''}
                onChange={(e) =>
                  setRatePerUnit(parseFloat(e.target.value) || 0)
                }
                placeholder="0"
                className={`${inputCls} tabular-nums`}
              />
            </div>
          )}

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              {chargeableType === 'Borongan' ? 'Harga Borongan (Ongkir Utama)' : 'Ongkos Kirim Utama'}
            </label>
            <input
              type="number"
              value={shippingCost || ''}
              onChange={(e) => {
                setAutoCalculate(false);
                setShippingCost(parseFloat(e.target.value) || 0);
              }}
              className={`${inputCls} tabular-nums font-bold`}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Biaya Packing (Rp)
            </label>
            <input
              type="number"
              value={packingCost || ''}
              onChange={(e) => setPackingCost(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Asuransi *
            </label>
            <select
              value={hasInsurance}
              onChange={(e) => {
                const next = e.target.value as 'Tidak' | 'Ya';
                setHasInsurance(next);
                if (next === 'Tidak') setInsuranceCost(0);
              }}
              className={inputCls}
            >
              <option value="Tidak">Tidak</option>
              <option value="Ya">Ya</option>
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Premi Asuransi (Rp)
            </label>
            <input
              type="number"
              disabled={hasInsurance === 'Tidak'}
              value={hasInsurance === 'Ya' ? insuranceCost || '' : ''}
              onChange={(e) =>
                setInsuranceCost(parseFloat(e.target.value) || 0)
              }
              placeholder={hasInsurance === 'Tidak' ? '0 (Tidak)' : '0'}
              className={`${inputCls} tabular-nums disabled:opacity-50`}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Biaya Handling / Lain-lain (Rp)
            </label>
            <input
              type="number"
              value={otherCost || ''}
              onChange={(e) => setOtherCost(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Rincian Biaya Handling (Opsional)
            </label>
            <input
              type="text"
              value={handlingNotes}
              onChange={(e) => setHandlingNotes(e.target.value)}
              placeholder="Misal: Forklift + TKBM"
              className={inputCls}
            />
          </div>
        </div>

        {/* Note / Keterangan di Bawah Cetak STT (Reff, Nopol Truk, Armada Kapal) */}
        <div>
          <label className="block text-slate-600 font-semibold mb-1">
            Note / Keterangan Cetak STT (Tampil di Bawah Resi)
          </label>
          <textarea
            rows={2}
            value={sttNotes}
            onChange={(e) => setSttNotes(e.target.value)}
            placeholder="Contoh: Ref SJ-001 | Nopol Truk L 9123 UX | Armada KM Dharma Rucitra V"
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-brand"
          />
        </div>

        {isProPlan && memberId && paymentType === 'Invoice' && (
          <div className="pt-1">
            {creditCheckLoading && !creditCheck ? (
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memeriksa plafon kredit member...</span>
              </div>
            ) : creditCheck ? (
              creditCheck.creditLimit <= 0 ? (
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Kontrol Kredit Pro:</strong> Plafon kredit member belum dibatasi (Unlimited).
                  </span>
                  <span className="font-mono">
                    Unpaid Saat Ini: <strong>{formatRupiah(creditCheck.currentUnpaid)}</strong>
                  </span>
                </div>
              ) : creditCheck.exceeded ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0" />
                    <span>
                      Peringatan Plafon Kredit: Proyeksi piutang melebihi limit!
                    </span>
                  </div>
                  <div className="font-mono text-[11px] flex flex-wrap gap-3">
                    <span>Limit: {formatRupiah(creditCheck.creditLimit)}</span>
                    <span>Unpaid: {formatRupiah(creditCheck.currentUnpaid)}</span>
                    <span className="font-bold text-rose-700">
                      Proyeksi: {formatRupiah(creditCheck.projectedBalance)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Plafon Kredit Aman</span>
                  </div>
                  <div className="font-mono flex flex-wrap gap-3">
                    <span>Limit: {formatRupiah(creditCheck.creditLimit)}</span>
                    <span>Unpaid: {formatRupiah(creditCheck.currentUnpaid)}</span>
                    <span className="font-bold">
                      Sisa: {formatRupiah(Math.max(0, creditCheck.creditLimit - creditCheck.projectedBalance))}
                    </span>
                  </div>
                </div>
              )
            ) : null}
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Tipe Pembayaran *
              </label>
              <select
                value={paymentType}
                onChange={(e) => {
                  const val = e.target.value as 'Cash' | 'COD' | 'Invoice';
                  setPaymentType(val);
                  if (val === 'Cash') setPaymentStatus('Paid');
                  else setPaymentStatus('Unpaid');
                }}
                className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 font-semibold"
              >
                <option value="Invoice">Invoice (Member Tempo)</option>
                <option value="Cash">Tunai (Cash)</option>
                <option value="COD">Bayar Tujuan (COD)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Status Bayar
              </label>
              <select
                value={paymentStatus}
                onChange={(e) =>
                  setPaymentStatus(e.target.value as 'Unpaid' | 'Paid')
                }
                className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 font-semibold"
              >
                <option value="Unpaid">Belum Lunas (Unpaid)</option>
                <option value="Paid">Lunas (Paid)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Opsi PPN Opsional (default tidak dicentang, default tarif 1.1%) */}
            <div className="flex items-center gap-2 bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-200">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-brand"
                />
                <span>PPN</span>
              </label>
              {taxEnabled && (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    aria-label="Persentase PPN"
                    className="w-14 h-7 px-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-gray-900 text-right tabular-nums focus:outline-none focus:border-brand"
                  />
                  <span className="text-xs font-bold text-slate-500">%</span>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums pl-1">
                    ({formatRupiah(taxAmount)})
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 bg-slate-50 px-5 py-2.5 rounded-2xl border border-slate-200">
              <span className="text-slate-600 font-semibold text-xs">
                Total Tagihan Resi:
              </span>
              <span className="text-lg font-extrabold text-brand tabular-nums">
                {formatRupiah(totalBill)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
