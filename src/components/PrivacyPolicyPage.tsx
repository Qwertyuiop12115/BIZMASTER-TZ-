import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { BizmasterLogo } from './Logo';
import { LanguageSelector } from './LanguageSelector';
import { useI18n } from '../lib/i18nContext';

interface PrivacyPolicyPageProps {
  onBack: () => void;
}

export function PrivacyPolicyPage({ onBack }: PrivacyPolicyPageProps) {
  const { language } = useI18n();
  const isSw = language === 'sw';
  const lastUpdated = isSw ? '26 Desemba 2026' : 'December 26, 2026';

  const sections = isSw
    ? [
        {
          title: '1. Taarifa Tunazokusanya',
          body: 'Unapotumia BIZMASTER TZ, tunakusanya taarifa za msingi za akaunti yako (jina kamili, barua pepe na utambulisho wa kuingia kupitia Firebase Authentication) pamoja na taarifa za biashara unazoingiza mwenyewe kama jina la biashara, namba ya simu, eneo, bidhaa, mauzo, matumizi, wateja, wauzaji, na madeni.',
        },
        {
          title: '2. Matumizi ya Taarifa Zako',
          body: 'Taarifa zako zinatumika pekee kukusaidia kusimamia biashara yako, kupunguza na kusawazisha stoo kiotomatiki unapouza, kutengeneza risiti na ripoti za biashara, kukupa arifa za bidhaa zinazoisha au madeni, na kukuwezesha kutumia msaidizi wa BIZMASTER AI. Hatuuzi wala hatugawi taarifa zako kwa watu wa tatu kwa matangazo.',
        },
        {
          title: '3. Hali ya Offline na Hifadhi ya Kifaa',
          body: 'Ili BIZMASTER TZ ifanye kazi hata mtandao ukikatika, nakala za msingi za data zako za biashara (pamoja na mauzo mapya yanayosubiri kutumwa) zinahifadhiwa kwa usalama ndani ya kifaa chako kwa kutenga kila akaunti kivyake. Unapobonyeza Toka (Logout), nakala ya data ya akaunti hiyo hufutwa kutoka kwenye kivinjari/kifaa hicho.',
        },
        {
          title: '4. Ruhusa ya Kamera (Barcode Scanner)',
          body: 'BIZMASTER TZ inaomba ruhusa ya kamera pale tu unapobonyeza kitufe cha kuchanganua barcode ya bidhaa. Picha au video hazirekodiwi wala hazipakiwi kwenye seva zetu — namba ya barcode pekee ndiyo inayosomwa.',
        },
        {
          title: '5. Malipo ya Simu (Mobile Money)',
          body: 'Malipo ya usajili (M-Pesa, Airtel Money, Tigo Pesa, HaloPesa) yanachakatwa kupitia mtoa huduma wa malipo Stakaba. BIZMASTER TZ haihifadhi kamwe namba yako ya siri (PIN) ya simu wala taarifa za kadi ya benki. Tunahifadhi tu kumbukumbu ya muamala (reference), mtandao, kiasi, na hali ya malipo.',
        },
        {
          title: '6. Msaidizi wa BIZMASTER AI',
          body: 'Unapouliza swali kwenye BIZMASTER AI, mfumo hutumia muhtasari wa data za biashara yako pekee kukupa ushauri unaokuhusu wewe. Data za biashara nyingine hazichanganywi na zako kamwe.',
        },
        {
          title: '7. Usalama wa Data',
          body: 'Tunatumia mawasiliano salama ya HTTPS, uthibitishaji wa akaunti kupitia Firebase, na kutenganisha data za kila biashara kwenye kanzidata (database) ili kuhakikisha hakuna mtumiaji mwingine anayeweza kuona rekodi za biashara yako.',
        },
        {
          title: '8. Haki Zako na Kufuta Akaunti',
          body: 'Una haki ya kuona, kurekebisha au kuomba kufutwa kwa akaunti yako na data zako zote za biashara wakati wowote. Tuma ombi lako kupitia barua pepe iliyo hapa chini na tutalishughulikia haraka iwezekanavyo.',
        },
        {
          title: '9. Mawasiliano',
          body: 'Kwa maswali yoyote kuhusu sera hii ya faragha au ulinzi wa taarifa zako, wasiliana nasi kupitia barua pepe: ahmadiseif12@gmail.com.',
        },
      ]
    : [
        {
          title: '1. Information We Collect',
          body: 'When you use BIZMASTER TZ, we collect basic account information (full name, email address, and authentication identifier via Firebase Authentication) along with the business records you enter, such as business name, phone number, location, products, sales, expenses, customers, suppliers, and debts.',
        },
        {
          title: '2. How We Use Your Information',
          body: 'We use your data strictly to operate your business workspace, automatically sync inventory on every sale, generate receipts and reports, deliver stock and debt notifications, and power BIZMASTER AI insights. We never sell or rent your data to advertisers.',
        },
        {
          title: '3. Offline Access & Device Storage',
          body: 'To support offline usage, BIZMASTER TZ stores a per-user cache of key business records and any queued offline sales locally on your device. Cached business data is isolated per account and cleared when you explicitly log out.',
        },
        {
          title: '4. Camera Permission (Barcode Scanner)',
          body: 'BIZMASTER TZ requests camera access only when you actively open the barcode scanner. Video frames are never recorded or uploaded to our servers; only the decoded barcode value is read.',
        },
        {
          title: '5. Mobile Money Payments',
          body: 'Subscription payments (M-Pesa, Airtel Money, Tigo Pesa, HaloPesa) are processed via Stakaba. BIZMASTER TZ never collects or stores your mobile money PIN or card details. We only store payment reference numbers, network, amount, and transaction status.',
        },
        {
          title: '6. BIZMASTER AI',
          body: 'When you ask BIZMASTER AI a question, only a tenant-isolated summary of your own business records is used to answer you. Data from other businesses is never mixed with yours.',
        },
        {
          title: '7. Data Security',
          body: 'All traffic uses HTTPS encryption, user sessions are verified via Firebase Authentication, and database queries strictly isolate each business workspace so other users cannot access your records.',
        },
        {
          title: '8. Your Rights & Account Deletion',
          body: 'You may view, update, or request deletion of your account and associated business data at any time by emailing us at the address below.',
        },
        {
          title: '9. Contact Us',
          body: 'For privacy questions or data deletion requests, contact us at: ahmadiseif12@gmail.com.',
        },
      ];

  return (
    <div className="min-h-screen bg-slate-50 text-[#0B1F3A]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-[#0B1F3A] transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{isSw ? 'Rudi' : 'Back'}</span>
            </button>
            <BizmasterLogo />
          </div>
          <LanguageSelector compact />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A] sm:text-3xl">
                {isSw ? 'Sera ya Faragha (Privacy Policy)' : 'Privacy Policy'}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {isSw
                  ? `Ilisasishwa mwisho: ${lastUpdated} · BIZMASTER TZ`
                  : `Last updated: ${lastUpdated} · BIZMASTER TZ`}
              </p>
            </div>
          </div>

          <p className="mt-6 text-sm leading-relaxed text-slate-700">
            {isSw
              ? 'Faragha yako na usalama wa taarifa za biashara yako ni kipaumbele chetu. Sera hii inaeleza kwa uwazi jinsi BIZMASTER TZ inavyokusanya, kuhifadhi, kutumia na kulinda taarifa zako unapotumia tovuti au app yetu.'
              : 'Your privacy and the security of your business records matter to us. This policy clearly explains how BIZMASTER TZ collects, stores, uses, and protects your information when you use our web or mobile app.'}
          </p>

          <div className="mt-8 space-y-6">
            {sections.map((section) => (
              <section key={section.title} className="space-y-1.5">
                <h2 className="font-display text-base font-semibold text-[#0B1F3A]">
                  {section.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">{section.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
            <p className="text-xs text-slate-500">
              © {new Date().getFullYear()} BIZMASTER TZ
            </p>
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg bg-[#047857] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#065f46]"
            >
              {isSw ? 'Rudi kwenye BIZMASTER TZ' : 'Return to BIZMASTER TZ'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
