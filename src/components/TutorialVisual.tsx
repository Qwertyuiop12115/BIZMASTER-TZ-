import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  CreditCard,
  Globe,
  HandCoins,
  Image as ImageIcon,
  LayoutDashboard,
  Package,
  Phone,
  Printer,
  Receipt,
  ScanBarcode,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { WhatsAppIcon } from './WhatsAppIcon';
import type { TutorialImageRecord, TutorialVisualKeyType } from '../lib/api';

function Pin({
  n,
  active,
  className = '',
}: {
  n: number;
  active: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold shadow-sm transition-transform ${
        active
          ? 'scale-110 bg-amber-400 text-[#0B1F3A] ring-2 ring-white'
          : 'bg-[#dc2626] text-white ring-1 ring-white/80'
      } ${className}`}
    >
      {n}
    </span>
  );
}

function ringCls(active: boolean) {
  return active
    ? 'ring-2 ring-amber-400 bg-amber-50/60 shadow-sm'
    : 'ring-1 ring-slate-200/80';
}

function MiniSidebar({ activeItem }: { activeItem: string }) {
  const items = [
    { id: 'dashboard', label: 'Dashibodi', icon: LayoutDashboard },
    { id: 'products', label: 'Bidhaa', icon: Package },
    { id: 'sales', label: 'Mauzo', icon: Receipt },
    { id: 'expenses', label: 'Matumizi', icon: Wallet },
    { id: 'customers', label: 'Wateja', icon: Users },
    { id: 'debts', label: 'Madeni', icon: HandCoins },
    { id: 'suppliers', label: 'Wasambazaji', icon: Truck },
    { id: 'reports', label: 'Ripoti', icon: BarChart3 },
    { id: 'ai', label: 'AI', icon: Sparkles },
  ];
  return (
    <div className="hidden w-28 shrink-0 flex-col bg-[#0B1F3A] p-2 text-slate-300 sm:flex">
      <div className="mb-2 border-b border-white/10 px-1.5 pb-1.5 text-[10px] font-bold tracking-tight text-white">
        BIZMASTER <span className="text-emerald-400">TZ</span>
      </div>
      <div className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isAct = activeItem === item.id;
          return (
            <div
              key={item.id}
              className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-[9px] font-medium ${
                isAct ? 'bg-[#047857] text-white' : 'text-slate-300'
              }`}
            >
              <Icon className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface TutorialVisualProps {
  visualKey: TutorialVisualKeyType;
  activeStep?: number; // 0-based
  compact?: boolean;
  uploadedImage?: TutorialImageRecord | null;
}

export function TutorialVisual({
  visualKey,
  activeStep = 0,
  compact = false,
  uploadedImage = null,
}: TutorialVisualProps) {
  // If Admin uploaded a real screenshot for this lesson/step, display it cleanly with optional pins
  if (uploadedImage) {
    return (
      <figure className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
        <div className={`relative w-full ${compact ? 'aspect-[16/10]' : 'max-h-[460px]'}`}>
          <img
            src={uploadedImage.imageDataUrl}
            alt={uploadedImage.caption || 'Picha ya mafunzo ya BIZMASTER TZ'}
            className={`w-full ${
              compact ? 'h-full object-cover' : 'max-h-[460px] object-contain mx-auto'
            }`}
          />
          {uploadedImage.annotations.map((pin) => (
            <div
              key={`${pin.number}-${pin.xPercent}-${pin.yPercent}`}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
            >
              <div className="flex flex-col items-center gap-0.5">
                <Pin n={pin.number} active={pin.number - 1 === activeStep} />
                {!compact && pin.label && (
                  <span className="max-w-[140px] rounded bg-[#0B1F3A]/90 px-1.5 py-0.5 text-center text-[10px] font-semibold text-white shadow">
                    {pin.label}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        {!compact && uploadedImage.caption && (
          <figcaption className="border-t border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700">
            {uploadedImage.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  const s = activeStep; // 0-based active step

  const renderScene = () => {
    switch (visualKey) {
      case 'getting-started':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-50 p-3 sm:grid-cols-2">
            <div
              className={`rounded-lg bg-white p-2.5 transition ${ringCls(s === 0)}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#0B1F3A]">Ingia / Jisajili</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className="mt-2 space-y-1">
                <div className="rounded border border-[#84CC16]/60 bg-[#84CC16]/10 px-2 py-1 text-[8px] font-semibold text-[#3F6212]">
                  Simu: 0754 100 200
                </div>
                <div className="rounded border border-slate-200 px-2 py-1 text-[8px] text-slate-400">
                  Jina kamili &amp; Barua pepe
                </div>
                <div className="rounded border border-slate-200 px-2 py-1 text-[8px] text-slate-400">
                  Nenosiri (angalau herufi 6)
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <div className={`rounded-lg bg-white p-2.5 transition ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-[#0B1F3A]">Usanidi wa Biashara</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="mt-1.5 space-y-1 text-[8px] text-slate-600">
                  <div className="rounded bg-slate-50 px-2 py-1">Duka la Amina · Rejareja</div>
                  <div className="rounded bg-slate-50 px-2 py-1">0754 100 200 · Kariakoo</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className={`flex flex-1 items-center justify-between rounded-lg bg-emerald-50 px-2 py-1.5 text-[8px] font-semibold text-emerald-800 ${ringCls(
                    s === 2,
                  )}`}
                >
                  <span>Free Plan</span>
                  <Pin n={3} active={s === 2} />
                </div>
                <div
                  className={`flex flex-1 items-center justify-between rounded-lg bg-white px-2 py-1.5 text-[8px] font-semibold text-[#0B1F3A] ${ringCls(
                    s === 3,
                  )}`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Globe className="h-2.5 w-2.5 text-[#047857]" /> SW / EN
                  </span>
                  <Pin n={4} active={s === 3} />
                </div>
              </div>
            </div>
          </div>
        );

      case 'dashboard':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <div className={`flex transition ${s === 1 ? 'ring-2 ring-inset ring-amber-400' : ''}`}>
              <MiniSidebar activeItem="dashboard" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-slate-200 bg-white px-2.5 py-1.5">
                <div className="flex items-center gap-1.5">
                  {s === 1 && <Pin n={2} active />}
                  <span className="text-[10px] font-bold text-[#0B1F3A]">Dashibodi</span>
                </div>
                <div className={`flex items-center gap-1.5 rounded px-1 py-0.5 ${ringCls(s === 2)}`}>
                  <Bell className="h-3 w-3 text-[#0B1F3A]" />
                  <span className="rounded bg-amber-100 px-1 text-[8px] font-bold text-amber-800">2</span>
                  <Globe className="h-3 w-3 text-slate-500" />
                  <Pin n={3} active={s === 2} />
                </div>
              </div>
              <div className="space-y-2 p-2.5">
                <div className={`grid grid-cols-2 gap-1.5 rounded-lg p-1 ${ringCls(s === 0)}`}>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <div className="flex items-center justify-between text-[8px] text-slate-500">
                      <span>Mauzo</span>
                      <Pin n={1} active={s === 0} />
                    </div>
                    <p className="mt-0.5 text-[10px] font-bold text-[#0B1F3A]">TZS 245,000</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[8px] text-slate-500">Faida Halisi</p>
                    <p className="mt-0.5 text-[10px] font-bold text-[#047857]">TZS 68,000</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[8px] text-slate-500">Matumizi</p>
                    <p className="mt-0.5 text-[10px] font-bold text-slate-700">TZS 32,000</p>
                  </div>
                  <div className="rounded bg-white p-1.5 border border-slate-100">
                    <p className="text-[8px] text-slate-500">Madeni</p>
                    <p className="mt-0.5 text-[10px] font-bold text-amber-700">TZS 60,000</p>
                  </div>
                </div>
                <div className={`flex flex-wrap items-center gap-1.5 rounded-lg bg-white p-1.5 ${ringCls(s === 3)}`}>
                  <span className="rounded bg-[#047857] px-2 py-1 text-[8px] font-semibold text-white">
                    + Rekodi Mauzo
                  </span>
                  <span className="rounded border border-slate-200 px-2 py-1 text-[8px] font-semibold text-[#0B1F3A]">
                    + Ongeza Bidhaa
                  </span>
                  <Pin n={4} active={s === 3} className="ml-auto" />
                </div>
              </div>
            </div>
          </div>
        );

      case 'products':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="products" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Bidhaa (Products)</span>
                <div className="flex items-center gap-1">
                  <span className="rounded bg-[#047857] px-2 py-0.5 text-[8px] font-semibold text-white">
                    + Ongeza Bidhaa
                  </span>
                  <Pin n={1} active={s === 0} />
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
                <div className="text-[8px] font-semibold text-slate-600">Jina la Bidhaa</div>
                <div className="rounded border border-slate-200 px-2 py-1 text-[9px] text-slate-800">
                  Sukari Kilo 1
                </div>
                <div className={`rounded-md bg-emerald-50/70 p-1.5 ${ringCls(s === 1)}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[8px] font-semibold text-[#0B1F3A]">
                      <ScanBarcode className="h-3 w-3 text-[#047857]" /> Barcode: 6294001234567
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#0B1F3A] px-1.5 py-0.5 text-[7px] font-semibold text-white">
                      Scan
                    </span>
                    <Pin n={2} active={s === 1} />
                  </div>
                </div>
                <div className={`grid grid-cols-3 gap-1 rounded p-1 text-[8px] ${ringCls(s === 2)}`}>
                  <div className="rounded bg-slate-50 px-1.5 py-1">Nunua: 2,800</div>
                  <div className="rounded bg-slate-50 px-1.5 py-1">Uza: 3,400</div>
                  <div className="flex items-center justify-between rounded bg-slate-50 px-1.5 py-1">
                    <span>Stoo: 50</span>
                    <Pin n={3} active={s === 2} />
                  </div>
                </div>
              </div>
              <div className={`flex items-center justify-between rounded bg-white px-2 py-1 text-[8px] text-slate-600 ${ringCls(s === 3)}`}>
                <span className="inline-flex items-center gap-1">
                  <Search className="h-2.5 w-2.5" /> Tafuta kwa jina au barcode...
                </span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      case 'barcode-scanner':
        return (
          <div className="flex h-full flex-col justify-between bg-[#0B1F3A] p-3 text-white">
            <div className={`flex items-center justify-between rounded-lg bg-white/10 px-2.5 py-1.5 ${ringCls(s === 0)}`}>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold">
                <ScanBarcode className="h-3.5 w-3.5 text-emerald-400" />
                Scan Barcode (Kamera ya Nyuma)
              </span>
              <Pin n={1} active={s === 0} />
            </div>
            <div className={`relative my-2 flex flex-1 flex-col items-center justify-center rounded-lg border-2 border-dashed border-emerald-400/80 bg-black/50 p-3 ${s === 1 || s === 2 ? 'ring-2 ring-amber-400' : ''}`}>
              <div className="flex items-center gap-1">
                <Camera className="h-3.5 w-3.5 text-emerald-300" />
                <span className="text-[8px] text-emerald-200">EAN-13 · EAN-8 · UPC · Code 128</span>
                <Pin n={2} active={s === 1} />
              </div>
              <div className="mt-2 flex h-10 w-36 items-center justify-center rounded border border-emerald-400 bg-white px-2">
                <div className="flex h-7 items-center gap-[2px]">
                  {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2].map((w, i) => (
                    <span
                      key={i}
                      className="h-full bg-[#0B1F3A]"
                      style={{ width: `${w * 2}px` }}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[8px] text-slate-300">
                <ArrowRight className="h-2.5 w-2.5 text-amber-400" />
                <span>Weka mstari ndani ya fremu yenye mwanga</span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
            <div className={`flex items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 text-[9px] text-slate-700 ${ringCls(s === 3)}`}>
              <span className="flex-1 truncate text-slate-500">Andika barcode au USB Scanner...</span>
              <span className="rounded bg-[#047857] px-2 py-0.5 text-[8px] font-semibold text-white">
                Jaribu Tena
              </span>
              <Pin n={4} active={s === 3} />
            </div>
          </div>
        );

      case 'sales':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="sales" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Mauzo Mapya</span>
                <div className="flex items-center gap-1">
                  <span className="inline-flex items-center gap-1 rounded bg-[#0B1F3A] px-1.5 py-0.5 text-[8px] font-semibold text-white">
                    <ScanBarcode className="h-2.5 w-2.5" /> Scan
                  </span>
                  <Pin n={1} active={s === 0} />
                </div>
              </div>
              <div className={`rounded-lg bg-white p-2 text-[8px] space-y-1 ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-[#0B1F3A]">
                  <span>Kikapu cha Mauzo</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1 text-slate-600">
                  <span>Mchele 5kg</span>
                  <span className="font-mono font-semibold">TZS 15,000</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Mafuta Chupa 1</span>
                  <span className="font-mono font-semibold">TZS 8,000</span>
                </div>
              </div>
              <div className={`flex items-center justify-between gap-1.5 rounded-lg bg-white px-2 py-1.5 text-[8px] ${ringCls(s === 2)}`}>
                <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                  Imelipwa (Paid)
                </span>
                <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                  Mkopo (Credit)
                </span>
                <Pin n={3} active={s === 2} />
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#047857] px-2.5 py-1.5 text-[9px] font-bold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                <span>Jumla: TZS 23,000</span>
                <span className="inline-flex items-center gap-1">
                  Kamilisha <Pin n={4} active={s === 3} />
                </span>
              </div>
            </div>
          </div>
        );

      case 'receipts':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-100 p-3 sm:grid-cols-5">
            <div className={`space-y-2 rounded-lg bg-white p-2.5 sm:col-span-2 ${ringCls(s === 0 || s === 1)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold text-[#0B1F3A]">
                <span>Ukubwa wa Risiti</span>
                <Pin n={2} active={s === 1} />
              </div>
              <div className="grid grid-cols-3 gap-1 text-center text-[8px] font-semibold">
                <div className="rounded bg-[#0B1F3A] py-1 text-white">A4</div>
                <div className="rounded bg-slate-100 py-1 text-slate-700">80mm</div>
                <div className="rounded bg-slate-100 py-1 text-slate-700">58mm</div>
              </div>
              <div className={`flex items-center justify-between rounded bg-[#047857] px-2 py-1.5 text-[8px] font-semibold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <Printer className="h-3 w-3" /> Print / PDF
                </span>
                <Pin n={4} active={s === 3} />
              </div>
              <div className="flex items-center justify-between rounded bg-emerald-50 px-2 py-1 text-[8px] font-semibold text-emerald-800">
                <span className="inline-flex items-center gap-1">
                  <WhatsAppIcon className="h-3 w-3" /> WhatsApp
                </span>
                <Pin n={1} active={s === 0} />
              </div>
            </div>
            <div className={`flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-[8px] text-slate-700 shadow-sm sm:col-span-3 ${ringCls(s === 2)}`}>
              <div className="flex items-start justify-between border-b border-dashed border-slate-300 pb-1.5">
                <div>
                  <p className="text-[10px] font-bold text-[#0B1F3A]">DUKA LA AMINA</p>
                  <p className="text-[7px] text-slate-500">Kariakoo · 0754 100 200</p>
                </div>
                <Pin n={3} active={s === 2} />
              </div>
              <div className="space-y-0.5 py-1.5">
                <div className="flex justify-between">
                  <span>Risiti #: BM-1042</span>
                  <span>24/12/2026</span>
                </div>
                <div className="flex justify-between">
                  <span>Saruji x10</span>
                  <span>TZS 180,000</span>
                </div>
              </div>
              <div className="flex justify-between border-t border-dashed border-slate-300 pt-1 text-[9px] font-bold text-[#0B1F3A]">
                <span>JUMLA (IMELIPWA)</span>
                <span>TZS 180,000</span>
              </div>
            </div>
          </div>
        );

      case 'whatsapp':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-50 p-3 sm:grid-cols-2">
            <div className={`space-y-1.5 rounded-lg bg-white p-2.5 ${ringCls(s === 0)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold text-[#0B1F3A]">
                <span>Mahali pa Kitufe</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[8px]">
                <span>Mauzo / Risiti</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#16a34a] px-1.5 py-0.5 font-semibold text-white">
                  <WhatsAppIcon className="h-2.5 w-2.5" /> Share
                </span>
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[8px]">
                <span>Madeni / Statement</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#16a34a] px-1.5 py-0.5 font-semibold text-white">
                  <WhatsAppIcon className="h-2.5 w-2.5" /> Share
                </span>
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-[8px]">
                <span>Ripoti</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#16a34a] px-1.5 py-0.5 font-semibold text-white">
                  <WhatsAppIcon className="h-2.5 w-2.5" /> Share Report
                </span>
              </div>
            </div>
            <div className={`space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 ${ringCls(s === 1 || s === 2 || s === 3)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold text-emerald-950">
                <span>WhatsApp Share Modal</span>
                <Pin n={2} active={s === 1} />
              </div>
              <div className={`rounded bg-white px-2 py-1 text-[8px] font-mono text-slate-700 ${ringCls(s === 2)}`}>
                Namba: +255 754 123 456 <Pin n={3} active={s === 2} className="ml-1" />
              </div>
              <div className="rounded bg-white p-1.5 text-[7.5px] leading-snug text-slate-700">
                *DUKA LA AMINA* · Risiti #BM-1042<br />
                Jumla: *TZS 45,000* (Imelipwa)
              </div>
              <div className={`flex items-center justify-between rounded bg-[#16a34a] px-2 py-1 text-[8px] font-bold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <WhatsAppIcon className="h-3 w-3" /> Fungua WhatsApp
                </span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      case 'customers':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="customers" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0 || s === 1)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Wateja (Customers)</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#047857] px-2 py-0.5 text-[8px] font-semibold text-white">
                  + Ongeza Mteja <Pin n={2} active={s === 1} />
                </span>
              </div>
              <div className={`flex items-center justify-between rounded bg-white px-2 py-1 text-[8px] text-slate-500 ${ringCls(s === 2)}`}>
                <span className="inline-flex items-center gap-1">
                  <Search className="h-2.5 w-2.5" /> Tafuta mteja...
                </span>
                <Pin n={3} active={s === 2} />
              </div>
              <div className={`space-y-1 rounded-lg bg-white p-2 text-[8px] ${ringCls(s === 0 || s === 3)}`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                  <div>
                    <p className="font-bold text-[#0B1F3A]">Halima Said</p>
                    <p className="text-slate-500">0762 888 999 · Mwenge</p>
                  </div>
                  <Pin n={1} active={s === 0} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-[#0B1F3A]">Mussa Ally</p>
                    <p className="text-slate-500">0754 123 456 · Kariakoo</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[7px] font-semibold text-[#047857]">
                    Mauzo/Madeni <Pin n={4} active={s === 3} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'debts':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="debts" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`grid grid-cols-3 gap-1.5 rounded-lg p-1 text-[8px] ${ringCls(s === 0)}`}>
                <div className="rounded bg-white p-1.5 border border-slate-100">
                  <span className="text-slate-500">Deni Halisi</span>
                  <p className="font-bold text-[#0B1F3A]">100,000</p>
                </div>
                <div className="rounded bg-white p-1.5 border border-slate-100">
                  <span className="text-slate-500">Imelipwa</span>
                  <p className="font-bold text-[#047857]">40,000</p>
                </div>
                <div className="flex items-start justify-between rounded bg-amber-50 p-1.5 border border-amber-200">
                  <div>
                    <span className="text-amber-800">Salio</span>
                    <p className="font-bold text-amber-900">60,000</p>
                  </div>
                  <Pin n={1} active={s === 0} />
                </div>
              </div>
              <div className={`flex flex-wrap items-center gap-1 rounded bg-white p-1.5 text-[7.5px] font-semibold ${ringCls(s === 1)}`}>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">Pending</span>
                <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800">Partially Paid</span>
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">Paid</span>
                <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-800">Overdue</span>
                <Pin n={2} active={s === 1} className="ml-auto" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-white p-2 text-[8px]">
                <div>
                  <p className="font-bold text-[#0B1F3A]">Neema John</p>
                  <p className="text-slate-500">Salio: TZS 60,000 · Partially Paid</p>
                </div>
                <div className="flex items-center gap-1">
                  <span className={`inline-flex items-center gap-1 rounded bg-[#047857] px-1.5 py-1 font-semibold text-white ${s === 2 ? 'ring-2 ring-amber-400' : ''}`}>
                    Rekodi Malipo <Pin n={3} active={s === 2} />
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded bg-[#16a34a] px-1.5 py-1 font-semibold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                    <WhatsAppIcon className="h-2.5 w-2.5" /> Statement <Pin n={4} active={s === 3} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        );

      case 'expenses':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="expenses" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Matumizi · TZS 40,000</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className={`grid grid-cols-2 gap-1.5 rounded-lg bg-white p-2 text-[8px] ${ringCls(s === 1)}`}>
                <div className="rounded bg-slate-50 px-2 py-1">Aina: Umeme (LUKU)</div>
                <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 font-bold text-[#0B1F3A]">
                  <span>TZS 25,000</span>
                  <Pin n={2} active={s === 1} />
                </div>
              </div>
              <div className={`space-y-1 rounded-lg bg-white p-2 text-[8px] ${ringCls(s === 2)}`}>
                <div className="flex justify-between border-b border-slate-100 pb-1">
                  <span>Maji ya duka</span>
                  <span className="font-semibold">TZS 8,000</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Usafiri wa mzigo</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    TZS 7,000 <Pin n={3} active={s === 2} />
                  </span>
                </div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1 text-[8px] font-semibold text-emerald-800 ${ringCls(s === 3)}`}>
                <span>Huingia moja kwa moja kwenye Faida Halisi</span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      case 'suppliers':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="suppliers" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Wasambazaji (Suppliers)</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className={`rounded-lg bg-white p-2 text-[8px] space-y-1 ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-[#0B1F3A]">
                  <span>+ Ongeza Msambazaji</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="rounded bg-slate-50 px-2 py-1 text-slate-600">
                  Karume Wholesale Ltd · 0784 222 333
                </div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-white px-2 py-1.5 text-[8px] text-slate-600 ${ringCls(s === 2)}`}>
                <span>Bidhaa: Sukari, Mchele, Unga</span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
          </div>
        );

      case 'reports':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="reports" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0 || s === 1)}`}>
                <span className="text-[10px] font-bold text-[#0B1F3A]">Ripoti za Biashara</span>
                <div className="flex items-center gap-1">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[7.5px] font-semibold">Mwezi Huu</span>
                  <Pin n={2} active={s === 1} />
                </div>
              </div>
              <div className={`rounded-lg bg-white p-2 ${ringCls(s === 0 || s === 2)}`}>
                <div className="mb-1 flex items-center justify-between text-[8px] font-semibold text-slate-600">
                  <span>Mauzo vs Matumizi</span>
                  <Pin n={3} active={s === 2} />
                </div>
                <div className="flex h-12 items-end gap-1.5 px-1">
                  {[65, 40, 82, 55, 95, 70].map((h, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-t ${i % 2 === 0 ? 'bg-[#047857]' : 'bg-[#0B1F3A]/80'}`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className={`flex items-center justify-between gap-1.5 rounded-lg bg-white px-2 py-1.5 text-[8px] font-semibold ${ringCls(s === 3)}`}>
                <span className="rounded border border-slate-200 px-2 py-0.5 text-[#0B1F3A]">
                  Pakua CSV
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#16a34a] px-2 py-0.5 text-white">
                  <WhatsAppIcon className="h-2.5 w-2.5" /> Share Report
                </span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      case 'subscription':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="reports" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-[#051328] px-2.5 py-1.5 text-[9px] font-bold text-white ${s === 0 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <CreditCard className="h-3 w-3 text-[#84CC16]" /> Mpango wa Sasa: Free Plan
                </span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className={`grid grid-cols-2 gap-1.5 rounded-lg p-1 text-[8px] sm:grid-cols-4 ${ringCls(s === 1)}`}>
                {['Free', 'Basic', 'Standard', 'Premium'].map((p, idx) => (
                  <div
                    key={p}
                    className={`rounded border p-1.5 text-center ${
                      idx === 2
                        ? 'border-[#65A30D] bg-[#84CC16]/15 font-bold text-[#3F6212]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <p>{p}</p>
                    {idx === 3 && <Pin n={2} active={s === 1} className="mt-0.5" />}
                  </div>
                ))}
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#051328] px-2.5 py-1.5 text-[8.5px] font-semibold text-white ${s === 2 ? 'ring-2 ring-amber-400' : ''}`}>
                <span>HaloPesa 0616085714 · Automatic STK Push</span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
          </div>
        );

      case 'halopesa-payments':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-50 p-3 sm:grid-cols-2">
            <div className="space-y-2">
              <div className={`rounded-lg bg-[#051328] p-2.5 text-white ${ringCls(s === 0)}`}>
                <div className="flex items-center justify-between text-[9px] font-bold">
                  <span className="inline-flex items-center gap-1">
                    <CreditCard className="h-3 w-3 text-[#84CC16]" /> Lipa Mpango
                  </span>
                  <Pin n={1} active={s === 0} />
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-[8px]">
                  <span className="rounded bg-[#84CC16] px-1.5 py-1 text-center font-bold text-[#051328]">
                    HaloPesa
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-1 text-center font-medium text-slate-200">
                    STK Push
                  </span>
                </div>
              </div>
              <div className={`rounded-lg border border-orange-200 bg-orange-50 p-2 text-[8px] ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-orange-900">
                  <span>HaloPesa: 0616085714</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <p className="mt-0.5 text-[7.5px] text-orange-800">
                  Jina: AHMADI SEIF ATHUMANI
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className={`rounded-lg bg-white p-2.5 text-[8px] space-y-1.5 ${ringCls(s === 2)}`}>
                <div className="flex items-center justify-between font-bold text-[#051328]">
                  <span>Weka Kumbukumbu ya SMS</span>
                  <Pin n={3} active={s === 2} />
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[8px] text-slate-700">
                  Simu: 0754 100 200
                </div>
                <div className="rounded border border-[#65A30D]/50 bg-[#84CC16]/10 px-2 py-1 font-mono text-[8px] font-bold text-[#3F6212]">
                  Ref: HP261227ABCD
                </div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[8px] font-bold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" /> Pending → Admin / WhatsApp
                </span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      case 'phone-auth':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-[#051328] p-3 text-white sm:grid-cols-2">
            <div className={`rounded-lg bg-white p-2.5 text-[#051328] space-y-1.5 ${ringCls(s === 0)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold">
                <span>Jisajili Akaunti Mpya</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className="rounded border border-slate-200 px-2 py-1 text-[8px] text-slate-500">
                Jina Kamili: Amina Hassan
              </div>
              <div className="rounded border border-[#65A30D] bg-[#84CC16]/10 px-2 py-1 text-[8px] font-semibold text-[#3F6212]">
                <Phone className="mr-1 inline h-2.5 w-2.5" />
                0712 345 678
              </div>
              <div className="rounded border border-slate-200 px-2 py-1 text-[8px] text-slate-500">
                Barua pepe &amp; Nenosiri
              </div>
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div className={`rounded-lg bg-white/10 p-2.5 space-y-1.5 ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between text-[9px] font-bold text-[#84CC16]">
                  <span>Ingia (Bila Google)</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="rounded bg-white/10 px-2 py-1 text-[8px] text-slate-100">
                  Simu (07.../06...) au Email
                </div>
                <div className="rounded bg-[#84CC16] px-2 py-1 text-center text-[8px] font-bold text-[#051328]">
                  Ingia Sasa
                </div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-white/10 px-2.5 py-1.5 text-[8px] text-slate-200 ${ringCls(s === 2)}`}>
                <span>Sasisha namba kwenye Mipangilio</span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
          </div>
        );

      case 'language-picker':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-50 p-3 sm:grid-cols-2">
            <div className={`rounded-lg bg-[#051328] p-2.5 text-white space-y-1.5 ${ringCls(s === 0)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3 w-3 text-[#84CC16]" /> Karibu BIZMASTER TZ
                </span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className="rounded border-2 border-[#84CC16] bg-[#84CC16]/15 px-2 py-1.5 text-[8.5px] font-bold text-white">
                TZ · Kiswahili (Chaguo la Kwanza)
              </div>
              <div className="rounded border border-white/20 px-2 py-1 text-[8px] text-slate-300">
                EN · English
              </div>
            </div>
            <div className="space-y-2">
              <div className={`rounded-lg bg-white p-2.5 text-[8px] ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-[#051328]">
                  <span>Kiteuzi cha Juu Kulia</span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[8px] font-semibold text-[#051328]">
                  <Globe className="h-3 w-3 text-[#4D7C0F]" /> Kiswahili ▾
                </div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#84CC16]/15 border border-[#65A30D]/40 p-2 text-[8px] font-semibold text-[#3F6212] ${ringCls(s === 2)}`}>
                <span>Inahifadhiwa kwenye akaunti yako</span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
          </div>
        );

      case 'whatsapp-support':
        return (
          <div className="grid h-full grid-cols-1 gap-2 bg-slate-50 p-3 sm:grid-cols-2">
            <div className={`space-y-1.5 rounded-lg bg-white p-2.5 ${ringCls(s === 0)}`}>
              <div className="flex items-center justify-between text-[9px] font-bold text-[#051328]">
                <span>Mahali pa Msaada</span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className="rounded bg-slate-50 px-2 py-1 text-[8px] text-slate-700">
                Menyu ya Pembeni &amp; Mipangilio
              </div>
              <div className="rounded bg-slate-50 px-2 py-1 text-[8px] text-slate-700">
                Ukurasa wa Kuingia &amp; Usajili
              </div>
              <div className="rounded bg-orange-50 px-2 py-1 text-[8px] font-semibold text-orange-800">
                Dirisha la Malipo ya HaloPesa
              </div>
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div className={`rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[8px] ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-emerald-950">
                  <span className="inline-flex items-center gap-1">
                    <WhatsAppIcon className="h-3 w-3 text-[#16A34A]" /> WhatsApp Rasmi
                  </span>
                  <Pin n={2} active={s === 1} />
                </div>
                <p className="mt-1 font-mono text-[9px] font-bold text-[#051328]">
                  +255 616 085 714
                </p>
                <p className="mt-0.5 text-[7.5px] text-emerald-900">
                  AHMADI SEIF ATHUMANI
                </p>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[8px] font-bold text-white ${s === 2 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <WhatsAppIcon className="h-3 w-3" /> Tuma Swali / SMS ya Malipo
                </span>
                <Pin n={3} active={s === 2} />
              </div>
            </div>
          </div>
        );

      case 'ai':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="ai" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1F3A]">
                  <Sparkles className="h-3 w-3 text-[#047857]" /> BIZMASTER AI
                </span>
                <div className="flex items-center gap-1">
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[7px] font-semibold text-emerald-800">
                    Bure
                  </span>
                  <Pin n={1} active={s === 0} />
                </div>
              </div>
              <div className={`flex flex-wrap gap-1 rounded-lg bg-white p-1.5 text-[7.5px] ${ringCls(s === 1)}`}>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  Biashara yangu inafanyaje?
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  Nani anadaiwa zaidi?
                </span>
                <Pin n={2} active={s === 1} className="ml-auto" />
              </div>
              <div className={`rounded-lg bg-emerald-50 p-2 text-[8px] text-emerald-950 ${ringCls(s === 2)}`}>
                <div className="flex items-center justify-between font-bold">
                  <span>Uchambuzi wa Data Halisi</span>
                  <Pin n={3} active={s === 2} />
                </div>
                <p className="mt-0.5 text-[7.5px] text-emerald-900">
                  Kulingana na rekodi zako: Mauzo TZS 245,000, Madeni TZS 60,000.
                </p>
              </div>
              <div className={`flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2 py-1 text-[8px] text-slate-500 ${ringCls(s === 3)}`}>
                <span>Andika swali kwa Kiswahili...</span>
                <span className="inline-flex items-center gap-1 text-[#047857]">
                  <Send className="h-3 w-3" /> <Pin n={4} active={s === 3} />
                </span>
              </div>
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="flex h-full overflow-hidden bg-slate-50">
            <MiniSidebar activeItem="settings" />
            <div className="flex-1 space-y-2 p-2.5">
              <div className={`flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ${ringCls(s === 0)}`}>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1F3A]">
                  <Settings className="h-3 w-3 text-[#047857]" /> Mipangilio (Settings)
                </span>
                <Pin n={1} active={s === 0} />
              </div>
              <div className={`rounded-lg bg-white p-2 text-[8px] space-y-1 ${ringCls(s === 1)}`}>
                <div className="flex items-center justify-between font-bold text-[#0B1F3A]">
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3 w-3 text-slate-500" /> Taarifa za Biashara
                  </span>
                  <Pin n={2} active={s === 1} />
                </div>
                <div className="rounded bg-slate-50 px-2 py-1">Duka la Amina · Kariakoo · 0754 100 200</div>
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-white px-2 py-1.5 text-[8px] ${ringCls(s === 2)}`}>
                <span className="inline-flex items-center gap-1 font-semibold text-[#0B1F3A]">
                  <ImageIcon className="h-3 w-3 text-[#047857]" /> Nembo (Logo) ya Risiti
                </span>
                <Pin n={3} active={s === 2} />
              </div>
              <div className={`flex items-center justify-between rounded-lg bg-[#047857] px-2.5 py-1 text-[8px] font-semibold text-white ${s === 3 ? 'ring-2 ring-amber-400' : ''}`}>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Hifadhi Mabadiliko
                </span>
                <Pin n={4} active={s === 3} />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${
        compact ? 'h-40' : 'min-h-[220px] sm:min-h-[260px]'
      }`}
    >
      {!compact && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-[10px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="ml-1 text-[#0B1F3A]">Muonekano wa BIZMASTER TZ</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#047857]">
            <ArrowDown className="h-3 w-3" /> Hatua {s + 1}
          </span>
        </div>
      )}
      <div className={compact ? 'h-full' : 'h-[210px] sm:h-[250px]'}>{renderScene()}</div>
    </div>
  );
}
