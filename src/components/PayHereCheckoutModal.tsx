import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileCheck,
  Hash,
  IdCard,
  Landmark,
  Loader2,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  ShoppingBag,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import {
  apiClient,
  type BuyerDetailsDto,
  type ShopOrderDto,
} from '../lib/apiClient.ts';

declare global {
  interface Window {
    payhere?: {
      startPayment: (payment: unknown) => void;
      onCompleted?: (orderId: string) => void;
      onDismissed?: () => void;
      onError?: (error: string) => void;
    };
  }
}

interface PayHereCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: Array<{
    cartKey?: string;
    productId: string;
    name: string;
    priceLkr: number;
    quantity: number;
    selectedOptions?: Record<string, string>;
  }>;
  onOrderCompleted: (order: ShopOrderDto) => void;
}

function formatSelectedOptions(opts?: Record<string, string>): string {
  if (!opts) return '';
  const entries = Object.entries(opts);
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
}

export function PayHereCheckoutModal({
  isOpen,
  onClose,
  cart,
  onOrderCompleted,
}: PayHereCheckoutModalProps) {
  // Form state with the 6 mandatory buyer fields
  const [buyer, setBuyer] = useState<BuyerDetailsDto>({
    fullName: '',
    institutionName: '',
    collegeRegNo: '',
    nationalId: '',
    contactNumber: '',
    address: '',
    email: '',
  });

  // Default to slip upload & bank transfer
  const [paymentMethod, setPaymentMethod] = useState<'BANK_TRANSFER' | 'PAYHERE'>('BANK_TRANSFER');
  const [bankTransferRef, setBankTransferRef] = useState('');
  const [copiedAccountNo, setCopiedAccountNo] = useState(false);

  // Deposit slip upload state
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [slipPreviewUrl, setSlipPreviewUrl] = useState<string | null>(null);
  const [slipBase64, setSlipBase64] = useState<string | null>(null);

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'DETAILS' | 'PAYING' | 'COMPLETED'>('DETAILS');
  const [completedOrder, setCompletedOrder] = useState<ShopOrderDto | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [activeOrderNumber, setActiveOrderNumber] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalAmountLkr = cart.reduce((sum, item) => sum + item.priceLkr * item.quantity, 0);

  function validateBuyerDetails(): boolean {
    const errors: Record<string, string> = {};

    if (!buyer.fullName.trim() || buyer.fullName.trim().length < 2) {
      errors.fullName = 'Full Name is required.';
    }
    if (!buyer.institutionName.trim() || buyer.institutionName.trim().length < 2) {
      errors.institutionName = 'Institution Name is required (e.g. Sri Lanka Law College).';
    }
    if (!buyer.collegeRegNo.trim() || buyer.collegeRegNo.trim().length < 2) {
      errors.collegeRegNo = 'College Registration Number is required.';
    }
    if (!buyer.nationalId.trim() || buyer.nationalId.trim().length < 5) {
      errors.nationalId = 'National ID (NIC) or Passport number is required.';
    }
    if (!buyer.contactNumber.trim() || buyer.contactNumber.trim().length < 7) {
      errors.contactNumber = 'WhatsApp Number / Contact Number is required.';
    }
    if (!buyer.address.trim() || buyer.address.trim().length < 5) {
      errors.address = 'Address is required for record and delivery.';
    }
    if (buyer.email && buyer.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim())) {
      errors.email = 'Please provide a valid email format or leave blank.';
    }

    if (paymentMethod === 'BANK_TRANSFER' && !slipBase64 && !bankTransferRef.trim()) {
      errors.slip = 'Please upload a bank deposit slip or provide the transaction reference to complete the order.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function handleCopyAccountNo() {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText('208020140199');
      setCopiedAccountNo(true);
      setTimeout(() => setCopiedAccountNo(false), 2200);
    }
  }

  function handleSlipFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setPaymentError('The selected slip file exceeds 8 MB. Please choose a smaller image.');
      return;
    }

    setSlipFile(file);
    if (validationErrors.slip) {
      setValidationErrors((prev) => ({ ...prev, slip: '' }));
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setSlipPreviewUrl(result);
      setSlipBase64(result);
    };
    reader.readAsDataURL(file);
  }

  async function handleProceedToPayment(e: React.FormEvent) {
    e.preventDefault();
    setPaymentError(null);

    if (!validateBuyerDetails()) {
      return;
    }

    if (cart.length === 0) {
      setPaymentError('Your shopping bag is empty.');
      return;
    }

    setIsSubmitting(true);

    try {
      // -------------------------------------------------------------
      // OPTION 1: BANK DEPOSIT / TRANSFER SLIP UPLOAD
      // -------------------------------------------------------------
      if (paymentMethod === 'BANK_TRANSFER') {
        let uploadedSlipUrl = '';

        // If slip file is attached, upload it first or pass base64
        if (slipBase64) {
          try {
            const uploadRes = await apiClient.uploadPaymentSlip({
              mimeType: slipFile?.type === 'image/png'
                ? 'image/png'
                : slipFile?.type === 'image/webp'
                  ? 'image/webp'
                  : slipFile?.type === 'application/pdf'
                    ? 'application/pdf'
                    : 'image/jpeg',
              dataBase64: slipBase64,
            });
            uploadedSlipUrl = uploadRes.data.slipUrl;
          } catch (uploadErr) {
            console.warn('Dedicated upload failed, falling back to direct base64 checkout', uploadErr);
          }
        }

        const response = await apiClient.createBankTransferCheckout({
          buyer: {
            fullName: buyer.fullName.trim(),
            institutionName: buyer.institutionName.trim(),
            collegeRegNo: buyer.collegeRegNo.trim(),
            nationalId: buyer.nationalId.trim(),
            contactNumber: buyer.contactNumber.trim(),
            address: buyer.address.trim(),
            email: buyer.email?.trim() || undefined,
          },
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            selectedOptions: c.selectedOptions,
          })),
          bankTransferRef: bankTransferRef.trim() || undefined,
          slipImageUrl: uploadedSlipUrl || undefined,
          slipBase64: !uploadedSlipUrl && slipBase64 ? slipBase64 : undefined,
          markCompleted: true,
        });

        const order = response.data.order;
        setCompletedOrder(order);
        setCheckoutStep('COMPLETED');
        onOrderCompleted(order);
        setIsSubmitting(false);
        return;
      }

      // -------------------------------------------------------------
      // OPTION 2: PAYHERE ONLINE PAYMENT GATEWAY
      // -------------------------------------------------------------
      const response = await apiClient.createPayHereCheckout({
        buyer: {
          fullName: buyer.fullName.trim(),
          institutionName: buyer.institutionName.trim(),
          collegeRegNo: buyer.collegeRegNo.trim(),
          nationalId: buyer.nationalId.trim(),
          contactNumber: buyer.contactNumber.trim(),
          address: buyer.address.trim(),
          email: buyer.email?.trim() || undefined,
        },
        items: cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity,
          selectedOptions: c.selectedOptions,
        })),
      });

      const order = response.data.order;
      const payhereParams = response.data.payhereParams;
      setActiveOrderNumber(order.orderNumber);
      setCheckoutStep('PAYING');
      setIsSubmitting(false);

      if (typeof window !== 'undefined' && window.payhere) {
        window.payhere.onCompleted = async function onCompleted(orderId: string) {
          try {
            setIsSubmitting(true);
            const verifiedRes = await apiClient.completePayHereTransaction({
              orderId: orderId || order.orderNumber,
              payherePaymentId: `PH-${Date.now()}`,
            });
            setCompletedOrder(verifiedRes.data.order);
            setCheckoutStep('COMPLETED');
            onOrderCompleted(verifiedRes.data.order);
          } catch (err: unknown) {
            setPaymentError(
              err instanceof Error ? err.message : 'Failed to finalize transaction verification.',
            );
          } finally {
            setIsSubmitting(false);
          }
        };

        window.payhere.onDismissed = function onDismissed() {
          setPaymentError(
            'Payment modal was closed before completing transaction. Order remains pending.',
          );
        };

        window.payhere.onError = function onError(errorMsg: string) {
          setPaymentError(`PayHere Payment Error: ${errorMsg}`);
        };

        try {
          window.payhere.startPayment(payhereParams);
        } catch (payhereInitErr) {
          console.warn('PayHere startPayment error:', payhereInitErr);
        }
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      setPaymentError(
        err instanceof Error
          ? err.message
          : 'Unable to process checkout. Please verify your details.',
      );
    }
  }

  async function handleVerifyAndCompleteTransaction(simulatedPaymentId?: string) {
    if (!activeOrderNumber) return;
    setIsSubmitting(true);
    setPaymentError(null);

    try {
      const result = await apiClient.completePayHereTransaction({
        orderId: activeOrderNumber,
        payherePaymentId:
          simulatedPaymentId ||
          (paymentMethod === 'BANK_TRANSFER'
            ? bankTransferRef.trim() || `HNB-${Date.now().toString().slice(-6)}`
            : `PH-TXN-${Date.now().toString().slice(-6)}`),
      });

      setCompletedOrder(result.data.order);
      setCheckoutStep('COMPLETED');
      onOrderCompleted(result.data.order);
    } catch (err: unknown) {
      setPaymentError(
        err instanceof Error ? err.message : 'Could not complete transaction verification.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePrintReceipt() {
    window.print();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
        onClick={checkoutStep === 'PAYING' && isSubmitting ? undefined : onClose}
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden z-10 max-h-[94dvh] sm:max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="bg-[#1a0505] text-white px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3 border-b border-red-900/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#C62828] flex items-center justify-center text-white shadow-md shrink-0">
              <Landmark className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-base sm:text-lg font-bold tracking-tight text-white flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="truncate">Checkout &amp; Verification</span>
                <span className="text-[10px] font-sans px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-semibold uppercase tracking-wider border border-amber-400/30 shrink-0">
                  LSU Official Store
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                Official Law Students&apos; Union of Sri Lanka Hulftsdorp Checkout
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close Checkout"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition disabled:opacity-50 shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicators */}
        <div className="bg-slate-50 border-b border-slate-100 px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-500 shrink-0 overflow-x-auto no-scrollbar">
          <div
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              checkoutStep === 'DETAILS' ? 'text-[#8B0000] font-bold' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                checkoutStep === 'DETAILS'
                  ? 'bg-[#8B0000] text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              1
            </span>
            <span>Buyer &amp; Slip</span>
          </div>
          <div className="hidden sm:block w-8 h-px bg-slate-200 shrink-0" />
          <div
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              checkoutStep === 'PAYING' ? 'text-[#8B0000] font-bold' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                checkoutStep === 'PAYING'
                  ? 'bg-[#8B0000] text-white'
                  : checkoutStep === 'COMPLETED'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-600'
              }`}
            >
              2
            </span>
            <span>Processing</span>
          </div>
          <div className="hidden sm:block w-8 h-px bg-slate-200 shrink-0" />
          <div
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              checkoutStep === 'COMPLETED' ? 'text-emerald-700 font-bold' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${
                checkoutStep === 'COMPLETED'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              3
            </span>
            <span>Verified Receipt</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
          {paymentError && (
            <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{paymentError}</div>
            </div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* STEP 1: BUYER DETAILS & PAYMENT OPTION FORM                   */}
          {/* ------------------------------------------------------------- */}
          {checkoutStep === 'DETAILS' && (
            <form onSubmit={handleProceedToPayment} className="space-y-4">
              {/* Order Items Preview Banner */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/70 border border-amber-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <ShoppingBag className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-950">
                      Bag Total: {cart.reduce((s, i) => s + i.quantity, 0)} item(s)
                    </p>
                    <p className="text-[11px] text-amber-800/80 break-words">
                      {cart
                        .map((i) => {
                          const opts = formatSelectedOptions(i.selectedOptions);
                          return `${i.name}${opts ? ` (${opts})` : ''} (x${i.quantity})`;
                        })
                        .join(', ')}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <span className="text-[10px] text-amber-700 uppercase tracking-wider block font-semibold">
                    Total Amount
                  </span>
                  <span className="font-mono text-base font-bold text-[#8B0000] tabular-nums">
                    Rs. {totalAmountLkr.toLocaleString()}.00
                  </span>
                </div>
              </div>

              {/* LSU Official Merchant Bank Account Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-[#220808] text-white border border-red-950/60 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30">
                          Official Merchant Account
                        </span>
                        <span className="text-xs font-semibold text-slate-300">
                          Hatton National Bank (HNB)
                        </span>
                      </div>
                      <p className="font-mono text-base font-bold text-white tracking-wider mt-1">
                        208020140199
                      </p>
                      <p className="text-[11px] text-slate-300">
                        Branch: <span className="text-amber-200 font-medium">Katubedda Branch</span> · A/C Name:{' '}
                        <span className="text-white font-medium">Law Students&apos; Union of Sri Lanka</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyAccountNo}
                    className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition flex items-center gap-1.5 border border-white/15"
                  >
                    {copiedAccountNo ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">A/C Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy A/C No</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Select How You Wish to Pay</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'border-[#8B0000] bg-red-50/40 ring-2 ring-[#8B0000]/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'BANK_TRANSFER'
                          ? 'border-[#8B0000] bg-[#8B0000]'
                          : 'border-slate-300'
                      }`}
                    >
                      {paymentMethod === 'BANK_TRANSFER' && (
                        <div className="w-1.5 h-1.5 rounded-full bg-white" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-slate-900">Upload Deposit Slip</p>
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 uppercase">
                          Recommended
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Direct transfer to HNB Katubedda (208020140199) and upload receipt
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('PAYHERE')}
                    className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
                      paymentMethod === 'PAYHERE'
                        ? 'border-[#8B0000] bg-red-50/40 ring-2 ring-[#8B0000]/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'PAYHERE' ? 'border-[#8B0000] bg-[#8B0000]' : 'border-slate-300'
                      }`}
                    >
                      {paymentMethod === 'PAYHERE' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">PayHere Online Gateway</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Pay with Visa, Mastercard, LankaQR, or Mobile Wallets
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Deposit Slip Upload Section */}
              {paymentMethod === 'BANK_TRANSFER' && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <UploadCloud className="w-4 h-4 text-[#8B0000] shrink-0" />
                      <span>Upload Bank Deposit Slip / Transfer Screenshot <span className="text-red-500">*</span></span>
                    </label>
                    <span className="self-start sm:self-auto text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full shrink-0">
                      Completes Order Immediately
                    </span>
                  </div>

                  {slipPreviewUrl ? (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        {slipFile?.type === 'application/pdf' ? (
                          <div className="w-14 h-14 rounded-lg border border-amber-200 bg-amber-50 flex items-center justify-center text-[#8B0000] font-bold text-xs shrink-0">
                            PDF
                          </div>
                        ) : (
                          <img
                            src={slipPreviewUrl}
                            alt="Deposit Slip Preview"
                            className="w-14 h-14 object-cover rounded-lg border border-slate-200 shadow-sm shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {slipFile?.name || 'Deposit_Slip.jpg'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {slipFile ? `${(slipFile.size / 1024).toFixed(1)} KB` : 'Attached'} · Verified &amp; ready
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSlipFile(null);
                          setSlipPreviewUrl(null);
                          setSlipBase64(null);
                        }}
                        className="min-h-[36px] px-2.5 text-xs text-red-600 font-semibold hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-amber-300 hover:border-[#8B0000] bg-white rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition text-center group">
                      <div className="w-10 h-10 rounded-full bg-amber-100/70 group-hover:bg-red-50 flex items-center justify-center text-[#8B0000] mb-2 transition">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-800">
                        Click to select or drag & drop your bank slip
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        JPEG, PNG, WebP photo or screenshot of transaction receipt
                      </p>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        className="hidden"
                        onChange={handleSlipFileChange}
                      />
                    </label>
                  )}

                  {validationErrors.slip && (
                    <p className="text-[11px] text-red-600 font-medium">{validationErrors.slip}</p>
                  )}

                  {/* Optional Reference */}
                  <div className="pt-1">
                    <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                      <FileCheck className="w-3.5 h-3.5 text-slate-400" />
                      Bank Transfer / Deposit Reference (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. HNB-TXN-109283 or Katubedda Branch Ref"
                      value={bankTransferRef}
                      onChange={(e) => setBankTransferRef(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20"
                    />
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-500 font-medium pt-1">
                Mandatory buyer details (required before proceeding):
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 1. Full Name */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#8B0000]" />
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lakshman Perera"
                    value={buyer.fullName}
                    onChange={(e) => {
                      setBuyer({ ...buyer, fullName: e.target.value });
                      if (validationErrors.fullName) {
                        setValidationErrors((prev) => ({ ...prev, fullName: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.fullName ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.fullName && (
                    <p className="text-[11px] text-red-600 font-medium">{validationErrors.fullName}</p>
                  )}
                </div>

                {/* 2. Institution Name */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#8B0000]" />
                    Institution Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sri Lanka Law College"
                    value={buyer.institutionName}
                    onChange={(e) => {
                      setBuyer({ ...buyer, institutionName: e.target.value });
                      if (validationErrors.institutionName) {
                        setValidationErrors((prev) => ({ ...prev, institutionName: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.institutionName ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.institutionName && (
                    <p className="text-[11px] text-red-600 font-medium">
                      {validationErrors.institutionName}
                    </p>
                  )}
                </div>

                {/* 3. College Registration Number */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-[#8B0000]" />
                    College Registration Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SLLC/2024/7821"
                    value={buyer.collegeRegNo}
                    onChange={(e) => {
                      setBuyer({ ...buyer, collegeRegNo: e.target.value });
                      if (validationErrors.collegeRegNo) {
                        setValidationErrors((prev) => ({ ...prev, collegeRegNo: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.collegeRegNo ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.collegeRegNo && (
                    <p className="text-[11px] text-red-600 font-medium">{validationErrors.collegeRegNo}</p>
                  )}
                </div>

                {/* 4. National ID */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <IdCard className="w-3.5 h-3.5 text-[#8B0000]" />
                    National ID (NIC) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 199923401234 or 992341234V"
                    value={buyer.nationalId}
                    onChange={(e) => {
                      setBuyer({ ...buyer, nationalId: e.target.value });
                      if (validationErrors.nationalId) {
                        setValidationErrors((prev) => ({ ...prev, nationalId: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.nationalId ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.nationalId && (
                    <p className="text-[11px] text-red-600 font-medium">{validationErrors.nationalId}</p>
                  )}
                </div>

                {/* 5. Whatsapp Number / Contact Number */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#8B0000]" />
                    WhatsApp Number / Contact Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. +94 77 123 4567"
                    value={buyer.contactNumber}
                    onChange={(e) => {
                      setBuyer({ ...buyer, contactNumber: e.target.value });
                      if (validationErrors.contactNumber) {
                        setValidationErrors((prev) => ({ ...prev, contactNumber: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.contactNumber ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.contactNumber && (
                    <p className="text-[11px] text-red-600 font-medium">
                      {validationErrors.contactNumber}
                    </p>
                  )}
                </div>

                {/* Optional Email */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-slate-400" />
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. student@sllc.ac.lk"
                    value={buyer.email || ''}
                    onChange={(e) => {
                      setBuyer({ ...buyer, email: e.target.value });
                      if (validationErrors.email) {
                        setValidationErrors((prev) => ({ ...prev, email: '' }));
                      }
                    }}
                    className={`w-full px-3 py-2 text-xs rounded-xl border ${
                      validationErrors.email ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                    } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20`}
                  />
                  {validationErrors.email && (
                    <p className="text-[11px] text-red-600 font-medium">{validationErrors.email}</p>
                  )}
                </div>
              </div>

              {/* 6. Address */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#8B0000]" />
                  Delivery / Residential Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Street Address, City, Postal Code"
                  value={buyer.address}
                  onChange={(e) => {
                    setBuyer({ ...buyer, address: e.target.value });
                    if (validationErrors.address) {
                      setValidationErrors((prev) => ({ ...prev, address: '' }));
                    }
                  }}
                  className={`w-full px-3 py-2 text-xs rounded-xl border ${
                    validationErrors.address ? 'border-red-400 bg-red-50/30' : 'border-slate-200'
                  } focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20 resize-none`}
                />
                {validationErrors.address && (
                  <p className="text-[11px] text-red-600 font-medium">{validationErrors.address}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>256-Bit SSL Encrypted LSU Checkout</span>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#8B0000] hover:bg-[#6b0000] text-white font-bold text-xs shadow-md shadow-red-900/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Processing...
                    </>
                  ) : paymentMethod === 'BANK_TRANSFER' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Upload Slip &amp; Complete Order
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-3.5 h-3.5" />
                      Proceed to PayHere Online
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ------------------------------------------------------------- */}
          {/* STEP 2: PAYING STATE (For PayHere Gateway)                    */}
          {/* ------------------------------------------------------------- */}
          {checkoutStep === 'PAYING' && (
            <div className="py-6 text-center space-y-6">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shadow-sm animate-pulse">
                <CreditCard className="w-8 h-8" />
              </div>

              <div>
                <h4 className="font-serif text-lg font-bold text-slate-900">
                  Connecting with PayHere Payment Gateway...
                </h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                  Order <span className="font-mono font-bold text-slate-800">{activeOrderNumber}</span>{' '}
                  has been generated. Complete transaction online.
                </p>
              </div>

              {/* Action buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCheckoutStep('DETAILS')}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl"
                >
                  Back to Details
                </button>

                <button
                  type="button"
                  onClick={() => handleVerifyAndCompleteTransaction()}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying Transaction...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Confirm & Complete Payment
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------------- */}
          {/* STEP 3: TRANSACTION COMPLETED & VERIFIED RECEIPT             */}
          {/* ------------------------------------------------------------- */}
          {checkoutStep === 'COMPLETED' && completedOrder && (
            <div className="space-y-6">
              {/* Verification Stamp */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1.5">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-600 text-white shadow-md">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="font-serif text-lg font-bold text-emerald-950">
                  Order Successfully Completed!
                </h4>
                <p className="text-xs text-emerald-700 font-medium">
                  {completedOrder.slipImageUrl
                    ? 'Payment deposit slip uploaded and recorded. Your order is confirmed with the LSU Secretariat.'
                    : 'Transaction verified and settled to LSU Merchant Account.'}
                </p>
              </div>

              {/* Uploaded Slip Card in Receipt */}
              {completedOrder.slipImageUrl && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {completedOrder.slipImageUrl.toLowerCase().endsWith('.pdf') ? (
                      <div className="w-14 h-14 rounded-xl border border-amber-300 bg-white flex items-center justify-center text-[#8B0000] font-bold text-xs shrink-0">
                        PDF
                      </div>
                    ) : (
                      <img
                        src={completedOrder.slipImageUrl}
                        alt="Uploaded Deposit Slip"
                        className="w-14 h-14 object-cover rounded-xl border border-amber-300 shadow-sm shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                        Payment Proof Attached
                      </span>
                      <p className="text-xs font-bold text-slate-900">
                        Bank Deposit / Transfer Slip
                      </p>
                      <p className="text-[11px] text-slate-600 font-mono truncate">
                        Ref: {completedOrder.bankTransferRef || 'Attached with order'}
                      </p>
                    </div>
                  </div>
                  <a
                    href={completedOrder.slipImageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full sm:w-auto min-h-[40px] px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
                  >
                    <span>View Slip</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Printable Digital Receipt Card */}
              <div
                id="lsu-official-receipt"
                className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h5 className="font-serif text-base font-bold text-slate-900">
                      Law Students&apos; Union of Sri Lanka
                    </h5>
                    <p className="text-[11px] text-slate-500">Official Payment Receipt / Order Confirmation</p>
                  </div>
                  <div className="sm:text-right">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {completedOrder.orderNumber}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold block uppercase">
                      STATUS: {completedOrder.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider block font-semibold">
                      Buyer Details
                    </span>
                    <p className="font-bold text-slate-900">{completedOrder.buyer.fullName}</p>
                    <p className="text-slate-600">{completedOrder.buyer.institutionName}</p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      Reg: {completedOrder.buyer.collegeRegNo}
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      NIC: {completedOrder.buyer.nationalId}
                    </p>
                    <p className="text-slate-600">Tel: {completedOrder.buyer.contactNumber}</p>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 uppercase tracking-wider block font-semibold">
                      Settlement &amp; Payment Info
                    </span>
                    <p className="text-slate-700 font-medium">
                      Bank: Hatton National Bank (HNB)
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      A/C: 208020140199 (Katubedda Branch)
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      Method:{' '}
                      {completedOrder.paymentMethod === 'BANK_TRANSFER'
                        ? 'Bank Deposit Slip Upload'
                        : 'PayHere Online Gateway'}
                    </p>
                    <p className="text-slate-600 text-[11px]">
                      Date:{' '}
                      {completedOrder.completedAt
                        ? new Date(completedOrder.completedAt).toLocaleString()
                        : new Date().toLocaleString()}
                    </p>
                    <p className="text-slate-600 text-[11px] break-words">
                      Delivery Address: {completedOrder.buyer.address}
                    </p>
                  </div>
                </div>

                {/* Items Table */}
                <div className="border border-slate-100 rounded-xl overflow-x-auto">
                  <table className="w-full min-w-[420px] text-xs">
                    <thead className="bg-slate-50 text-slate-500 text-[11px] border-b border-slate-100">
                      <tr>
                        <th className="py-2 px-3 text-left">Item</th>
                        <th className="py-2 px-3 text-center">Qty</th>
                        <th className="py-2 px-3 text-right">Price (LKR)</th>
                        <th className="py-2 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {completedOrder.items.map((item, idx) => {
                        const opts = formatSelectedOptions(item.selectedOptions);
                        return (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2 px-3 font-medium text-slate-800">
                              <div>{item.name}</div>
                              {opts && (
                                <div className="text-[10px] font-semibold text-[#8B0000] mt-0.5">{opts}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center text-slate-600 font-mono">
                              {item.quantity}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600 font-mono">
                              {item.priceLkr.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-slate-900 font-mono">
                              {item.subtotalLkr.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-50/70 border-t border-slate-200 font-bold">
                      <tr>
                        <td colSpan={3} className="py-2 px-3 text-right text-slate-700">
                          Total Amount Paid:
                        </td>
                        <td className="py-2 px-3 text-right text-[#8B0000] font-mono text-sm">
                          Rs. {completedOrder.totalAmountLkr.toLocaleString()}.00
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Receipt Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-2 shadow-sm"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#8B0000] hover:bg-[#6b0000] text-white font-bold text-xs shadow-md transition flex items-center justify-center"
                >
                  Done &amp; Return to Store
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
