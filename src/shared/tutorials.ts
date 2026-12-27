export type TutorialCategory = 'mwanzo' | 'mauzo' | 'fedha' | 'ripoti';

export type TutorialTargetSection =
  | 'dashboard'
  | 'products'
  | 'sales'
  | 'expenses'
  | 'customers'
  | 'debts'
  | 'suppliers'
  | 'reports'
  | 'ai'
  | 'subscription'
  | 'settings';

export type TutorialVisualKey =
  | 'getting-started'
  | 'dashboard'
  | 'products'
  | 'barcode-scanner'
  | 'sales'
  | 'receipts'
  | 'whatsapp'
  | 'customers'
  | 'debts'
  | 'expenses'
  | 'suppliers'
  | 'reports'
  | 'subscription'
  | 'halopesa-payments'
  | 'phone-auth'
  | 'language-picker'
  | 'whatsapp-support'
  | 'ai'
  | 'settings';

export interface TutorialStep {
  title: string;
  instruction: string;
  highlightLabel: string;
}

export interface TutorialAnnotationPin {
  number: number;
  xPercent: number; // 0..100
  yPercent: number; // 0..100
  label: string;
}

export interface TutorialSeedDefinition {
  slug: string;
  sortOrder: number;
  title: string;
  featureTag: string;
  shortDescription: string;
  category: TutorialCategory;
  visualKey: TutorialVisualKey;
  targetSection: TutorialTargetSection;
  targetLabel: string;
  estimatedMinutes: number;
  isFeatured: boolean;
  meaning: string;
  importance: string;
  steps: TutorialStep[];
  exampleScenario: string;
  exampleOutcome: string;
  tips: string[];
  mistakes: string[];
}

export interface TutorialCategoryInfo {
  id: TutorialCategory | 'zote';
  label: string;
  description: string;
}

export const TUTORIAL_CATEGORIES: TutorialCategoryInfo[] = [
  {
    id: 'zote',
    label: 'Zote',
    description: 'Masomo yote ya BIZMASTER TZ.',
  },
  {
    id: 'mwanzo',
    label: 'Kuanza & Dashibodi',
    description: 'Usajili, usanidi wa biashara na kusoma Dashibodi.',
  },
  {
    id: 'mauzo',
    label: 'Bidhaa & Mauzo',
    description: 'Bidhaa, Barcode Scanner, Mauzo, Risiti na WhatsApp.',
  },
  {
    id: 'fedha',
    label: 'Wateja, Madeni & Fedha',
    description: 'Wateja, Madeni, Matumizi na Wasambazaji.',
  },
  {
    id: 'ripoti',
    label: 'Ripoti, AI & Mipangilio',
    description: 'Ripoti, Mipango ya Usajili, BIZMASTER AI na Mipangilio.',
  },
];

export const TUTORIAL_CATEGORY_LABEL: Record<TutorialCategory, string> = {
  mwanzo: 'Kuanza & Dashibodi',
  mauzo: 'Bidhaa & Mauzo',
  fedha: 'Wateja, Madeni & Fedha',
  ripoti: 'Ripoti, AI & Mipangilio',
};

export const VISUAL_KEY_OPTIONS: { key: TutorialVisualKey; label: string }[] = [
  { key: 'getting-started', label: 'Kuanza & Usanidi wa Biashara' },
  { key: 'dashboard', label: 'Dashboard – Dashibodi' },
  { key: 'products', label: 'Products – Bidhaa' },
  { key: 'barcode-scanner', label: 'Barcode Scanner' },
  { key: 'sales', label: 'Sales – Mauzo' },
  { key: 'receipts', label: 'Receipt Printing – Risiti' },
  { key: 'whatsapp', label: 'WhatsApp Sharing' },
  { key: 'customers', label: 'Customers – Wateja' },
  { key: 'debts', label: 'Debt Management – Madeni' },
  { key: 'expenses', label: 'Expenses – Matumizi' },
  { key: 'suppliers', label: 'Suppliers – Wasambazaji' },
  { key: 'reports', label: 'Reports – Ripoti' },
  { key: 'subscription', label: 'Subscription Plans – Usajili' },
  { key: 'halopesa-payments', label: 'Malipo ya HaloPesa & Automatic' },
  { key: 'phone-auth', label: 'Kuingia kwa Simu / Barua Pepe' },
  { key: 'language-picker', label: 'Chaguo la Lugha (Kiswahili / English)' },
  { key: 'whatsapp-support', label: 'Msaada wa Wateja (WhatsApp)' },
  { key: 'ai', label: 'BIZMASTER AI' },
  { key: 'settings', label: 'Settings – Mipangilio' },
];

export const TARGET_SECTION_OPTIONS: { value: TutorialTargetSection; label: string }[] = [
  { value: 'dashboard', label: 'Dashibodi (Dashboard)' },
  { value: 'products', label: 'Bidhaa (Products)' },
  { value: 'sales', label: 'Mauzo (Sales)' },
  { value: 'expenses', label: 'Matumizi (Expenses)' },
  { value: 'customers', label: 'Wateja (Customers)' },
  { value: 'debts', label: 'Madeni (Debts / Madeni)' },
  { value: 'suppliers', label: 'Wasambazaji (Suppliers)' },
  { value: 'reports', label: 'Ripoti (Reports)' },
  { value: 'ai', label: 'BIZMASTER AI' },
  { value: 'subscription', label: 'Usajili (Subscription)' },
  { value: 'settings', label: 'Mipangilio (Settings)' },
];

export const INITIAL_TUTORIAL_SEEDS: TutorialSeedDefinition[] = [
  {
    slug: 'kuanza',
    sortOrder: 1,
    title: 'Jinsi ya kuanza kutumia BIZMASTER TZ',
    featureTag: 'Getting Started',
    shortDescription:
      'Hatua za awali za kufungua akaunti kwa namba ya simu na barua pepe, kusanidi taarifa za biashara na kuchagua lugha.',
    category: 'mwanzo',
    visualKey: 'getting-started',
    targetSection: 'dashboard',
    targetLabel: 'Fungua Dashibodi',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Huu ni mchakato wa kwanza wa kufungua akaunti yako binafsi ya BIZMASTER TZ na kuweka taarifa za msingi za duka au biashara yako ili mfumo ukutengenezee eneo lako maalum la kazi.',
    importance:
      'Kusanidi biashara kwa usahihi tangu siku ya kwanza kunahakikisha risiti zako, ujumbe wa WhatsApp, ripoti za fedha na usalama wa data zako (multi-tenant isolation) vinalindwa kwa biashara yako pekee.',
    steps: [
      {
        title: 'Fungua akaunti au ingia',
        instruction:
          'Kwenye ukurasa wa mwanzo, jaza jina kamili, namba ya simu ya Tanzania, barua pepe na nenosiri la angalau herufi 6. Unapoingia tena unaweza kutumia namba ya simu au barua pepe.',
        highlightLabel: 'Ingia / Jisajili',
      },
      {
        title: 'Jaza taarifa za biashara yako',
        instruction:
          'Baada ya kuingia mara ya kwanza, weka jina la biashara, aina ya biashara, namba ya simu ya Tanzania (mf. 0712 345 678) na eneo biashara ilipo.',
        highlightLabel: 'Fomu ya Usanidi',
      },
      {
        title: 'Pokea Mpango wa Bure moja kwa moja',
        instruction:
          'Ukibonyeza kukamilisha, mfumo unawasha Mpango wa Bure (Free Plan) moja kwa moja bila kuhitaji kulipa kwanza.',
        highlightLabel: 'Free Plan Tayari',
      },
      {
        title: 'Chagua lugha (Kiswahili / English)',
        instruction:
          'Kwa mteja mpya Kiswahili ndiyo lugha ya kwanza moja kwa moja. Unaweza kuendelea na Kiswahili au kubadili kwenda English kupitia kiteuzi cha lugha juu kulia.',
        highlightLabel: 'Kiteuzi cha Lugha',
      },
    ],
    exampleScenario:
      'Amina anafungua "Duka la Amina" huko Kariakoo. Anajisajili kwa jina lake, simu "0754 100 200", barua pepe na nenosiri, kisha anaingiza jina la duka, aina "Rejareja" na eneo "Kariakoo, Dar es Salaam".',
    exampleOutcome:
      'Ndani ya dakika moja anafungua Dashibodi akiwa na Mpango wa Bure, tayari kuongeza bidhaa zake za kwanza.',
    tips: [
      'Tumia barua pepe ya kazi ambayo unaweza kuipata muda wowote.',
      'Andika jina rasmi la biashara kwa sababu litaonekana juu ya kila risiti.',
      'Lugha unayochagua itakumbukwa hata ukitoka na kuingia kwenye simu nyingine.',
    ],
    mistakes: [
      'Kuandika namba ya simu isiyo sahihi — wateja watashindwa kukupigia kutoka kwenye risiti.',
      'Kutumia nenosiri fupi sana chini ya herufi 6 au rahisi kukisiwa.',
      'Kufungua akaunti nyingi kwa biashara moja badala ya kutumia akaunti moja ya biashara.',
    ],
  },
  {
    slug: 'dashboard',
    sortOrder: 2,
    title: 'Dashboard – Dashibodi',
    featureTag: 'Dashboard',
    shortDescription:
      'Soma kwa haraka muhtasari wa mauzo, matumizi, faida, bidhaa zilizo chini stoo, arifa na menyu ya pembeni.',
    category: 'mwanzo',
    visualKey: 'dashboard',
    targetSection: 'dashboard',
    targetLabel: 'Fungua Dashibodi',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Dashibodi (Dashboard) ni ukurasa mkuu wa muhtasari unaokupa picha ya haraka ya afya ya biashara yako yote pindi tu unapoingia kwenye BIZMASTER TZ.',
    importance:
      'Inakuokoa muda wa kufungua ripoti ndefu kila asubuhi. Kwa sekunde chache tu unajua mauzo ya leo, fedha iliyokusanywa, matumizi, madeni yanayodaiwa na bidhaa zinazokaribia kuisha.',
    steps: [
      {
        title: 'Kagua kadi za muhtasari wa juu',
        instruction:
          'Soma namba kuu kwenye kadi za juu: Mauzo, Matumizi, Faida na Idadi ya Bidhaa pamoja na taarifa za madeni.',
        highlightLabel: 'Kadi za Takwimu',
      },
      {
        title: 'Tumia menyu ya pembeni (Sidebar)',
        instruction:
          'Kwenye kompyuta menyu ipo kushoto; kwenye simu bonyeza alama ya mistari mitatu (☰) juu kushoto ili kufungua sehemu zote: Bidhaa, Mauzo, Matumizi, Wateja, Madeni, Wasambazaji, Ripoti, BIZMASTER AI, Mafunzo, Usajili na Mipangilio.',
        highlightLabel: 'Menyu ya Pembeni',
      },
      {
        title: 'Angalia kengele ya arifa (Notifications)',
        instruction:
          'Juu kulia karibu na kiteuzi cha lugha kuna alama ya kengele. Bonyeza kuona tahadhari za bidhaa zilizopungua stoo au madeni yanayokaribia/yaliyochelewa.',
        highlightLabel: 'Kengele ya Arifa',
      },
      {
        title: 'Tumia vitufe vya hatua za haraka',
        instruction:
          'Bonyeza vitufe vya haraka kwenye Dashibodi kwenda moja kwa moja kurekodi mauzo mapya, kuongeza bidhaa au kuangalia ripoti.',
        highlightLabel: 'Hatua za Haraka',
      },
    ],
    exampleScenario:
      'Asubuhi saa 2:00, Juma wa "Sinza Mini Mart" anafungua Dashibodi kwenye simu yake ya Android. Anaona kengele ina arifa 2: mafuta ya kupikia yamebaki chupa 2 na deni la mteja limepitisha tarehe.',
    exampleOutcome:
      'Anaagiza mzigo wa mafuta mapema kabla hayajaisha kabisa na anamtumia mteja ukumbusho wa heshima kupitia WhatsApp.',
    tips: [
      'Kagua Dashibodi kila asubuhi na kila jioni unapofunga duka.',
      'Tumia kitufe cha lugha juu kulia kubadili haraka kati ya Kiswahili na English.',
      'Kwenye simu, funga menyu baada ya kuchagua sehemu ili upate nafasi kubwa zaidi.',
    ],
    mistakes: [
      'Kupuuza arifa za kengele — inaweza kusababisha kuishiwa bidhaa zinazotoka haraka.',
      'Kuchanganya mauzo ya jumla (pamoja na mikopo) na fedha taslimu zilizokusanywa.',
    ],
  },
  {
    slug: 'bidhaa',
    sortOrder: 3,
    title: 'Products – Usimamizi wa bidhaa',
    featureTag: 'Products',
    shortDescription:
      'Ongeza bidhaa mpya, weka Barcode chini ya jina la bidhaa, bei ya kununua na kuuza, stoo na kikomo cha tahadhari.',
    category: 'mauzo',
    visualKey: 'products',
    targetSection: 'products',
    targetLabel: 'Fungua Bidhaa',
    estimatedMinutes: 4,
    isFeatured: false,
    meaning:
      'Sehemu ya Products (Bidhaa) ni daftari lako la kidijitali la stoo (inventory). Hapa ndipo unaposajili kila bidhaa unayouza, bei yake, idadi iliyopo na namba yake ya barcode.',
    importance:
      'Inazuia hasara ya kuuza bila kujua gharama halisi, inakujulisha bidhaa zinazokaribia kuisha, na inafanya mchakato wa kuuza na kuhesabu faida uwe sahihi kabisa.',
    steps: [
      {
        title: 'Fungua Bidhaa na bonyeza Ongeza Bidhaa',
        instruction:
          'Chagua "Bidhaa" (Products) kwenye menyu ya pembeni, kisha bonyeza kitufe cha kuongeza bidhaa mpya.',
        highlightLabel: 'Ongeza Bidhaa',
      },
      {
        title: 'Weka Jina la Bidhaa na Barcode',
        instruction:
          'Andika jina la bidhaa. Moja kwa moja chini yake utaona kisanduku cha Barcode — unaweza kuiandika kwa mkono au kubonyeza "Scan Barcode" kuisoma kwa kamera.',
        highlightLabel: 'Kisanduku cha Barcode',
      },
      {
        title: 'Weka Bei ya Kununua, Bei ya Kuuza na Stoo',
        instruction:
          'Ingiza bei ya kununua (TZS), bei ya kuuza (TZS), idadi ya bidhaa iliyopo stoo na kiwango cha chini cha kukupa tahadhari bidhaa ikipungua.',
        highlightLabel: 'Bei & Idadi Stoo',
      },
      {
        title: 'Hifadhi na tafuta kwa jina au barcode',
        instruction:
          'Bonyeza Hifadhi. Baadaye unaweza kutafuta bidhaa yoyote kwa jina au barcode, kuhariri bei au kuongeza mzigo mpya.',
        highlightLabel: 'Jedwali la Bidhaa',
      },
    ],
    exampleScenario:
      'Amina anaongeza "Sukari Kilo 1": bei ya kununua TZS 2,800, bei ya kuuza TZS 3,400, idadi stoo 50, kikomo cha tahadhari 10, na ana-scan barcode ya pakiti.',
    exampleOutcome:
      'Kila kilo ikiuzwa, mfumo unajua faida ni TZS 600 na utampatia tahadhari stoo ikifika kilo 10.',
    tips: [
      'Kila bidhaa ipe barcode yake ya kipekee ndani ya duka lako.',
      'Tumia majina mafupi na yaliyo wazi (mf. "Unga Sembe 2kg" badala ya "Unga").',
      'Sasisha idadi ya stoo kila unapopokea mzigo mpya kutoka kwa msambazaji.',
    ],
    mistakes: [
      'Kuweka bei ya kununua sawa na bei ya kuuza — ripoti itaonyesha faida TZS 0.',
      'Kuacha bei ya kununua tupu au sifuri — faida itaonekana kubwa kuliko ukweli.',
      'Kusajili bidhaa ile ile mara mbili kwa majina tofauti.',
    ],
  },
  {
    slug: 'barcode-scanner',
    sortOrder: 4,
    title: 'Barcode Scanner – Kichanganuzi cha Barcode',
    featureTag: 'Barcode Scanner',
    shortDescription:
      'Soma barcode za bidhaa (EAN-13, EAN-8, UPC, Code 128, Code 39) kwa kamera ya simu au kifaa cha USB wakati wa kuongeza bidhaa au kuuza.',
    category: 'mauzo',
    visualKey: 'barcode-scanner',
    targetSection: 'sales',
    targetLabel: 'Fungua Mauzo',
    estimatedMinutes: 4,
    isFeatured: true,
    meaning:
      'Barcode Scanner ni zana iliyojengwa ndani ya BIZMASTER TZ inayokuwezesha kutumia kamera ya simu/kompyuta au USB scanner kutambua bidhaa mara moja kupitia mistari yake ya barcode.',
    importance:
      'Inaharakisha huduma kwenye kaunta wakati wateja ni wengi, inapunguza makosa ya kuchagua bidhaa isiyosahihi na inakurahisishia kusajili bidhaa mpya haraka.',
    steps: [
      {
        title: 'Bonyeza kitufe cha "Scan Barcode"',
        instruction:
          'Utakiona kwenye fomu ya Bidhaa (chini ya jina la bidhaa) na kwenye ukurasa wa Mauzo. Bonyeza kufungua dirisha la kamera.',
        highlightLabel: 'Kitufe cha Scan',
      },
      {
        title: 'Ruhusu kamera ya nyuma',
        instruction:
          'Kivinjari kikiomba ruhusa ya kamera, bonyeza "Ruhusu" (Allow). Kwenye simu mfumo huchagua kamera ya nyuma kwa uwazi zaidi.',
        highlightLabel: 'Fremu ya Kamera',
      },
      {
        title: 'Lenga barcode ndani ya fremu',
        instruction:
          'Weka mistari ya barcode ndani ya fremu ikiwa na mwanga wa kutosha. Inasoma EAN-13, EAN-8, UPC-A, UPC-E, Code 128 na Code 39.',
        highlightLabel: 'Mwanga & Msimamo',
      },
      {
        title: 'Tumia njia mbadala ya mkono au USB',
        instruction:
          'Ikiwa kamera imezuiwa au kuna giza, bonyeza "Jaribu Tena" au andika namba ya barcode kwa mkono (au piga na USB scanner) kwenye kisanduku cha chini.',
        highlightLabel: 'Andika / USB Fallback',
      },
    ],
    exampleScenario:
      'Mteja anakuja na soda 2 na sabuni 1. Baraka wa duka la Arusha anabonyeza "Scan Barcode" kwenye Mauzo, anascan kila kitu na bidhaa zinaingia kwenye kikapu zenyewe.',
    exampleOutcome:
      'Mauzo yanakamilika ndani ya sekunde 15 bila kutafuta majina kwenye orodha ndefu.',
    tips: [
      'Safisha lensi ya kamera ya simu na hakikisha kuna mwanga mzuri dukani.',
      'Kwenye Mauzo, ukiscan bidhaa ile ile mara mbili idadi yake huongezeka kwa +1.',
      'Kama unatumia kompyuta ya kaunta, USB barcode scanner inafanya kazi moja kwa moja kwenye kisanduku cha barcode.',
    ],
    mistakes: [
      'Kukataa ruhusa ya kamera kwenye kivinjari kisha kushangaa kwanini skrini ni nyeusi.',
      'Kushikilia barcode karibu mno au mbali mno na kamera.',
      'Kusahau kuweka barcode kwenye bidhaa kwanza — mfumo hautaitambua wakati wa kuuza.',
    ],
  },
  {
    slug: 'mauzo',
    sortOrder: 5,
    title: 'Sales – Mauzo',
    featureTag: 'Sales',
    shortDescription:
      'Rekodi mauzo ya taslimu (Paid) au mkopo (Credit), ongeza bidhaa nyingi kwenye kikapu, na stoo ipungue moja kwa moja.',
    category: 'mauzo',
    visualKey: 'sales',
    targetSection: 'sales',
    targetLabel: 'Fungua Mauzo',
    estimatedMinutes: 4,
    isFeatured: false,
    meaning:
      'Sehemu ya Sales (Mauzo) ni kaunta yako ya kidijitali ambapo unarekodi kila bidhaa inayouzwa — iwe ni ya kulipa papo hapo (taslimu/simu) au ya kuchukua kwa mkopo.',
    importance:
      'Kila mauzo yanapohifadhiwa hapa, stoo inapunguzwa kiotomatiki mara moja tu, risiti inatengenezwa, na kama ni mkopo deni linaundwa moja kwa moja kwenye Madeni bila kuhesabu fedha ambayo haijalipwa kama taslimu.',
    steps: [
      {
        title: 'Fungua sehemu ya Mauzo',
        instruction:
          'Bonyeza "Mauzo" kwenye menyu ya pembeni kuona fomu ya mauzo mapya na Historia ya Mauzo chini yake.',
        highlightLabel: 'Fomu ya Mauzo',
      },
      {
        title: 'Ongeza bidhaa kwenye kikapu',
        instruction:
          'Chagua bidhaa kutoka kwenye orodha au bonyeza "Scan Barcode". Weka idadi na ongeza bidhaa nyingi kwenye mauzo hayo hayo kama mteja ananunua zaidi ya kitu kimoja.',
        highlightLabel: 'Kikapu cha Mauzo',
      },
      {
        title: 'Chagua aina ya malipo na mteja',
        instruction:
          'Chagua "Imelipwa" (Paid) kwa malipo ya taslimu/M-Pesa/Tigo Pesa/benki, au "Mkopo" (Credit) kwa mteja atakayelipa baadaye. Kwenye mkopo, chagua mteja na tarehe ya mwisho ya kulipa.',
        highlightLabel: 'Hali ya Malipo',
      },
      {
        title: 'Kagua jumla na kamilisha mauzo',
        instruction:
          'Thibitisha kiasi cha TZS kisha kamilisha mauzo. Baada ya hapo unaweza kuchapisha risiti au kuituma kupitia WhatsApp.',
        highlightLabel: 'Kamilisha Mauzo',
      },
    ],
    exampleScenario:
      'Mussa ananunua mchele kilo 5 (@ TZS 3,000 = 15,000) na mafuta chupa 1 (TZS 8,000). Jumla ni TZS 23,000 na analipa taslimu.',
    exampleOutcome:
      'Risiti yenye jumla ya TZS 23,000 inatolewa, stoo ya mchele inapungua kwa 5 na mafuta kwa 1, na mauzo yanaingia kwenye Dashibodi.',
    tips: [
      'Rekodi kila mauzo mara tu unapouza — usisubiri hadi jioni ukasahau.',
      'Chagua mteja hata kwa mauzo makubwa ya taslimu ili uweze kumtumia risiti kwa WhatsApp.',
      'Kwa mauzo ya mkopo, weka tarehe ya malipo (due date) iliyo wazi na mteja aikubali.',
    ],
    mistakes: [
      'Kuchagua "Imelipwa" (Paid) kwa mteja ambaye bado hajalipa — itaongeza fedha ya uongo kwenye taslimu.',
      'Kurekodi mauzo yale yale mara mbili.',
      'Kuuza bidhaa ambayo stoo yake haijasasishwa.',
    ],
  },
  {
    slug: 'risiti',
    sortOrder: 6,
    title: 'Receipt Printing – Risiti',
    featureTag: 'Receipt Printing',
    shortDescription:
      'Fungua hakiki ya risiti, chagua ukubwa wa karatasi A4, 80mm au 58mm, chapisha au hifadhi kama PDF na uchapishe tena wakati wowote.',
    category: 'mauzo',
    visualKey: 'receipts',
    targetSection: 'sales',
    targetLabel: 'Fungua Historia ya Mauzo',
    estimatedMinutes: 3,
    isFeatured: true,
    meaning:
      'Receipt Printing ni mfumo wa kutengeneza risiti za kitaalamu zenye jina la duka lako, nembo, namba ya risiti, tarehe, orodha ya bidhaa, bei, jumla na hali ya malipo.',
    importance:
      'Risiti safi inaongeza imani ya wateja wako, inasaidia kuzuia migogoro ya bei au malipo, na inakusaidia kuweka kumbukumbu za mauzo kwa ukaguzi wa baadaye.',
    steps: [
      {
        title: 'Bonyeza kitufe cha Risiti',
        instruction:
          'Mara baada ya kukamilisha mauzo au kwenye Historia ya Mauzo, bonyeza kitufe cha Risiti kwenye mauzo husika.',
        highlightLabel: 'Historia ya Mauzo',
      },
      {
        title: 'Chagua ukubwa wa karatasi',
        instruction:
          'Chagua A4 (printa ya ofisini), 80mm (printa ya thermal ya kaunta) au 58mm (printa ndogo ya mkononi).',
        highlightLabel: 'A4 / 80mm / 58mm',
      },
      {
        title: 'Kagua hakiki ya risiti',
        instruction:
          'Hakikisha jina la biashara, nembo, simu, namba ya risiti, bidhaa, kiasi na hali ya malipo vinaonekana sawa.',
        highlightLabel: 'Hakiki ya Risiti',
      },
      {
        title: 'Chapisha au hifadhi kama PDF',
        instruction:
          'Bonyeza kitufe cha "Print / Chapisha". Chagua printa yako au chagua "Save as PDF" kuhifadhi nakala kwenye simu au kompyuta.',
        highlightLabel: 'Chapisha / PDF',
      },
    ],
    exampleScenario:
      'Kampuni ndogo ya ujenzi inanunua mifuko 10 ya saruji kwenye duka la vifaa vya ujenzi huko Mwanza na kuomba risiti. Mhudumu anachagua ukubwa wa A4 na kuchapisha PDF.',
    exampleOutcome:
      'Mteja anapata risiti yenye nembo ya duka, namba ya kipekee ya risiti na orodha kamili ya bidhaa.',
    tips: [
      'Pakia nembo (Logo) yako kwenye Mipangilio ili risiti zionekane za kitaalamu zaidi.',
      'Kama printa haipo, hifadhi kama PDF au tuma risiti kupitia WhatsApp.',
      'Unaweza kuchapisha tena risiti yoyote ya zamani kutoka kwenye Historia ya Mauzo.',
    ],
    mistakes: [
      'Kuchagua ukubwa wa A4 kwenye printa ndogo ya thermal ya 58mm — maandishi yatakatika.',
      'Kusahau kusasisha namba ya simu au eneo la duka kwenye Mipangilio.',
    ],
  },
  {
    slug: 'whatsapp',
    sortOrder: 7,
    title: 'WhatsApp Sharing – Kushiriki kwa WhatsApp',
    featureTag: 'WhatsApp Sharing',
    shortDescription:
      'Tuma risiti za mauzo, taarifa za madeni na muhtasari wa ripoti kwa wateja au washirika wako kupitia WhatsApp kwa kubonyeza mara moja.',
    category: 'mauzo',
    visualKey: 'whatsapp',
    targetSection: 'sales',
    targetLabel: 'Fungua Mauzo',
    estimatedMinutes: 3,
    isFeatured: true,
    meaning:
      'WhatsApp Sharing ni kipengele kinachotengeneza ujumbe safi ulioandaliwa tayari wa risiti, taarifa ya deni au ripoti na kuufungua moja kwa moja kwenye WhatsApp.',
    importance:
      'Nchini Tanzania, wateja wengi wanapendelea kupokea risiti na taarifa za madeni kwenye WhatsApp. Hii inakuokoa gharama za karatasi na inaharakisha mawasiliano na wateja.',
    steps: [
      {
        title: 'Bonyeza kitufe cha kijani cha WhatsApp',
        instruction:
          'Vitufe vya kijani vya WhatsApp vinaonekana wazi kwenye Historia ya Mauzo, ndani ya Hakiki ya Risiti, kwenye kila deni na Taarifa ya Deni (Madeni), na kwenye Ripoti ("Share Report").',
        highlightLabel: 'Kitufe cha WhatsApp',
      },
      {
        title: 'Kagua muhtasari wa ujumbe',
        instruction:
          'Dirisha la kushiriki linafunguka na kukuonyesha maandishi kamili (jina la biashara, namba ya risiti/deni, kiasi cha TZS, tarehe na salio).',
        highlightLabel: 'Hakiki ya Ujumbe',
      },
      {
        title: 'Hakiki namba ya Tanzania (+255)',
        instruction:
          'Kama mteja ana namba iliyohifadhiwa, mfumo unaijaza na kuirekebisha kwenda +255. Unaweza pia kuihariri ili kumtumia mtu mwingine.',
        highlightLabel: 'Namba (+255)',
      },
      {
        title: 'Tuma kupitia WhatsApp au nakili',
        instruction:
          'Bonyeza kutuma WhatsApp ili programu ifunguke na ujumbe wako ukiwa tayari, au tumia "Copy" kunakili maandishi.',
        highlightLabel: 'Fungua WhatsApp',
      },
    ],
    exampleScenario:
      'Baada ya kurekodi mauzo ya TZS 45,000 kwa mteja Neema (0754 123 456), Amina anabonyeza "Share via WhatsApp". Ujumbe unafunguka WhatsApp ya +255754123456.',
    exampleOutcome:
      'Neema anapata risiti yake papo hapo kwenye simu yake bila kusubiri karatasi.',
    tips: [
      'Hifadhi namba za simu za wateja wako wa kudumu kwenye sehemu ya Wateja ili zijazwe zenyewe.',
      'Tumia "Share Report" kwenye Ripoti kumtumia mshirika wako muhtasari wa wiki au mwezi.',
      'Kama ujumbe unahusu deni, ukumbushe mteja kwa lugha ya heshima na uaminifu.',
    ],
    mistakes: [
      'Kutuma ujumbe bila kukagua kama namba ya simu ni ya mteja sahihi.',
      'Kuandika namba bila kuanza na 0 au 255.',
    ],
  },
  {
    slug: 'wateja',
    sortOrder: 8,
    title: 'Customers – Wateja',
    featureTag: 'Customers',
    shortDescription:
      'Hifadhi majina, namba za simu na maelezo ya wateja wako wa kudumu ili kuunganisha mauzo, risiti za WhatsApp na madeni.',
    category: 'fedha',
    visualKey: 'customers',
    targetSection: 'customers',
    targetLabel: 'Fungua Wateja',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Sehemu ya Customers (Wateja) ni daftari lako la mawasiliano ya wateja wote wa biashara yako — majina yao, namba za simu na maelezo ya ziada.',
    importance:
      'Inakusaidia kuwajua wateja wako wa thamani, kutuma risiti na taarifa za madeni kwa urahisi, na kufuatilia historia ya kila mteja bila kutegemea kumbukumbu za kichwani.',
    steps: [
      {
        title: 'Fungua sehemu ya Wateja',
        instruction:
          'Kutoka kwenye menyu ya pembeni, chagua "Wateja" (Customers) kuona orodha ya wateja wako wote.',
        highlightLabel: 'Orodha ya Wateja',
      },
      {
        title: 'Bonyeza Ongeza Mteja',
        instruction:
          'Jaza jina kamili la mteja, namba ya simu ya Tanzania (mf. 0712 345 678) na maelezo au eneo analoishi/kufanyia kazi.',
        highlightLabel: 'Fomu ya Mteja',
      },
      {
        title: 'Tafuta au hariri taarifa',
        instruction:
          'Tumia kisanduku cha kutafuta kupata mteja haraka na sasisha namba yake ya simu muda wowote.',
        highlightLabel: 'Utafutaji',
      },
      {
        title: 'Mchague kwenye Mauzo na Madeni',
        instruction:
          'Mteja akishahifadhiwa hapa, ataonekana moja kwa moja unapokwenda kurekodi mauzo ya taslimu au mkopo.',
        highlightLabel: 'Muunganisho',
      },
    ],
    exampleScenario:
      'Rehema wa duka la nguo anamsajili mteja wake wa kudumu "Halima Said — 0762 888 999, Mwenge".',
    exampleOutcome:
      'Wakati Halima anaponunua kwa mkopo wa TZS 80,000, Rehema anamchagua kwa kubonyeza mara moja tu.',
    tips: [
      'Andika jina na eneo au jina la kazi (mf. "Mussa Ally — Fundi") ili usiwachanganye wateja wenye majina yanayofanana.',
      'Hakikisha namba ya simu ina WhatsApp kama unapenda kumtumia risiti.',
    ],
    mistakes: [
      'Kumwandikisha mteja mmoja mara mbili — itagawa historia ya madeni yake.',
      'Kuacha namba ya simu tupu kwa mteja anayechukua mikopo.',
    ],
  },
  {
    slug: 'madeni',
    sortOrder: 9,
    title: 'Debt Management – Madeni',
    featureTag: 'Debts / Madeni',
    shortDescription:
      'Fuatilia madeni yote ya wateja, rekodi malipo ya awamu au kamili, tazama historia ya malipo na tuma taarifa ya deni kupitia WhatsApp.',
    category: 'fedha',
    visualKey: 'debts',
    targetSection: 'debts',
    targetLabel: 'Fungua Madeni',
    estimatedMinutes: 5,
    isFeatured: true,
    meaning:
      'Sehemu ya Debts / Madeni inasimamia fedha zote ambazo wateja wanadaiwa na biashara yako kutokana na mauzo ya mkopo (Credit Sales), pamoja na historia kamili ya malipo yao.',
    importance:
      'Mikopo isiyofuatiliwa ndiyo chanzo kikubwa cha kukosa mtaji. Mfumo huu hauhesabu mkopo ambao haujalipwa kama taslimu mkononi, haupunguzi stoo mara mbili, na hauhesabu malipo ya deni mara mbili.',
    steps: [
      {
        title: 'Kagua muhtasari wa juu wa Madeni',
        instruction:
          'Fungua "Debts / Madeni" kuona jumla ya madeni, kiasi kilicholipwa, salio linalodaiwa na madeni yaliyochelewa (Overdue).',
        highlightLabel: 'Muhtasari wa Salio',
      },
      {
        title: 'Tafuta na chuja kwa hali ya deni',
        instruction:
          'Chuja madeni kwa mteja, tarehe au hali: Inasubiri (Pending), Imelipwa Nusu (Partially Paid), Imelipwa (Paid) au Imechelewa (Overdue).',
        highlightLabel: 'Vichujio & Hali',
      },
      {
        title: 'Rekodi malipo ya awamu au kamili',
        instruction:
          'Bonyeza "Rekodi Malipo" kwenye deni husika, weka kiasi anacholipa mteja na njia ya malipo. Salio linajisasisha mara moja na kuingia kwenye historia ya malipo.',
        highlightLabel: 'Rekodi Malipo',
      },
      {
        title: 'Fungua Taarifa ya Deni & tuma WhatsApp',
        instruction:
          'Bonyeza kufungua Taarifa ya Deni ya Mteja (Statement) ili kuichapisha au kuisafirisha, au bonyeza kitufe cha kijani cha WhatsApp kumkumbusha mteja.',
        highlightLabel: 'Statement / WhatsApp',
      },
    ],
    exampleScenario:
      'Neema anachukua bidhaa za mkopo za TZS 100,000 za kulipa ndani ya siku 14. Baada ya siku 7 analipa TZS 40,000 kupitia M-Pesa.',
    exampleOutcome:
      'Salio linashuka kuwa TZS 60,000, hali inabadilika kuwa "Imelipwa Nusu" (Partially Paid), na TZS 40,000 pekee ndiyo inahesabiwa kama fedha iliyokusanywa.',
    tips: [
      'Weka tarehe halisi ya mwisho wa malipo (due date) kwa kila deni.',
      'Tuma taarifa ya deni kupitia WhatsApp siku 2 kabla ya tarehe ya malipo.',
      'Kagua vichujio vya "Overdue" kila wiki ili kulinda mzunguko wa mtaji.',
    ],
    mistakes: [
      'Kuingiza malipo ya deni kama "mauzo mapya" — itaharibu hesabu za mauzo na stoo.',
      'Kukubali mteja aongeze deni jipya bila kuangalia salio lake la zamani.',
      'Kurekodi malipo yale yale mara mbili.',
    ],
  },
  {
    slug: 'matumizi',
    sortOrder: 10,
    title: 'Expenses – Matumizi',
    featureTag: 'Expenses',
    shortDescription:
      'Rekodi gharama zote za uendeshaji kama kodi, umeme (LUKU), usafiri na mishahara ili ujue faida halisi ya biashara.',
    category: 'fedha',
    visualKey: 'expenses',
    targetSection: 'expenses',
    targetLabel: 'Fungua Matumizi',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Sehemu ya Expenses (Matumizi) ni daftari la kurekodi kila shilingi inayotoka kwenye biashara kwa ajili ya uendeshaji — siyo manunuzi ya bidhaa za kuuza tu.',
    importance:
      'Biashara inaweza kuuza sana lakini ikapata hasara kama matumizi ni makubwa mno. Kurekodi matumizi kunakupa hesabu sahihi ya faida halisi (Net Profit).',
    steps: [
      {
        title: 'Fungua sehemu ya Matumizi',
        instruction:
          'Kwenye menyu ya pembeni, chagua "Matumizi" (Expenses) kuona jumla ya matumizi na orodha ya rekodi zote.',
        highlightLabel: 'Jumla ya Matumizi',
      },
      {
        title: 'Ongeza matumizi mapya',
        instruction:
          'Chagua aina ya matumizi (mf. kodi, umeme, usafiri, mishahara), weka maelezo mafupi, tarehe na kiasi cha TZS.',
        highlightLabel: 'Fomu ya Matumizi',
      },
      {
        title: 'Kagua na futa rekodi iliyokosewa',
        instruction:
          'Kama uliingiza kiasi kisicho sahihi, futa rekodi hiyo na ingiza upya ili ripoti zako zibaki safi.',
        highlightLabel: 'Orodha ya Matumizi',
      },
      {
        title: 'Tazama athari kwenye Ripoti na AI',
        instruction:
          'Matumizi yote yanatolewa moja kwa moja kwenye hesabu za faida kwenye Dashibodi, Ripoti na BIZMASTER AI.',
        highlightLabel: 'Hesabu ya Faida',
      },
    ],
    exampleScenario:
      'Amina analipa umeme wa LUKU TZS 25,000, maji TZS 8,000 na nauli ya kuchukua mzigo Kariakoo TZS 7,000 (jumla TZS 40,000).',
    exampleOutcome:
      'Ripoti ya mwezi inatoa TZS 40,000 kutoka kwenye faida ghafi na kumuonyesha faida halisi iliyobaki.',
    tips: [
      'Rekodi hata matumizi madogo kama nauli au mifuko ya kufungashia.',
      'Tenganisha matumizi binafsi ya nyumbani na matumizi ya biashara.',
    ],
    mistakes: [
      'Kusahau kurekodi kodi ya pango na mishahara ya wafanyakazi.',
      'Kuchukua fedha za duka kwa matumizi binafsi bila kurekodi.',
    ],
  },
  {
    slug: 'wasambazaji',
    sortOrder: 11,
    title: 'Suppliers – Wasambazaji',
    featureTag: 'Suppliers',
    shortDescription:
      'Hifadhi majina, namba za simu na bidhaa za wauzaji wa jumla ili kuagiza mzigo mpya kwa haraka bila kupoteza mawasiliano.',
    category: 'fedha',
    visualKey: 'suppliers',
    targetSection: 'suppliers',
    targetLabel: 'Fungua Wasambazaji',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Sehemu ya Suppliers (Wasambazaji) ni orodha ya makampuni, viwanda au wauzaji wa jumla wanaokuletea bidhaa za kuuza dukani kwako.',
    importance:
      'Inakulinda dhidi ya kupoteza namba za wasambazaji wa kuaminika na inakusaidia kulinganisha vyanzo vyako vya mzigo haraka bidhaa zinapopungua stoo.',
    steps: [
      {
        title: 'Fungua sehemu ya Wasambazaji',
        instruction:
          'Chagua "Wasambazaji" (Suppliers) kwenye menyu ya pembeni.',
        highlightLabel: 'Orodha ya Wasambazaji',
      },
      {
        title: 'Ongeza msambazaji mpya',
        instruction:
          'Jaza jina la msambazaji au kampuni, namba ya simu, bidhaa anazokuletea na maelezo au eneo.',
        highlightLabel: 'Fomu ya Msambazaji',
      },
      {
        title: 'Tafuta na sasisha mawasiliano',
        instruction:
          'Tumia utafutaji kupata msambazaji kwa jina au bidhaa, na hariri taarifa zake simu ikibadilika.',
        highlightLabel: 'Utafutaji & Hariri',
      },
    ],
    exampleScenario:
      'Baraka anahifadhi "Karume Wholesale Ltd — 0784 222 333" anayemletea sukari, mchele na unga wa ngano.',
    exampleOutcome:
      'Stoo ya sukari inapopungua, Baraka anapata namba ya kuagiza mzigo ndani ya sekunde chache.',
    tips: [
      'Andika aina ya bidhaa anazoleta msambazaji ili utafutaji uwe rahisi.',
      'Hifadhi wasambazaji wawili au zaidi kwa bidhaa muhimu ili usikwame mmoja akikosa mzigo.',
    ],
    mistakes: [
      'Kutegemea namba za simu zilizohifadhiwa kwenye karatasi zinazoweza kupotea.',
      'Kusahau kusasisha namba ya simu msambazaji anapobadili laini.',
    ],
  },
  {
    slug: 'ripoti',
    sortOrder: 12,
    title: 'Reports – Ripoti',
    featureTag: 'Reports',
    shortDescription:
      'Chambua mwenendo wa mauzo, matumizi, faida, bidhaa zinazouzwa zaidi, pakua CSV au shiriki muhtasari kupitia WhatsApp.',
    category: 'ripoti',
    visualKey: 'reports',
    targetSection: 'reports',
    targetLabel: 'Fungua Ripoti',
    estimatedMinutes: 4,
    isFeatured: false,
    meaning:
      'Sehemu ya Reports (Ripoti) inakusanya taarifa zako zote za mauzo, matumizi, stoo na madeni na kuzigeuza kuwa grafu, majedwali na muhtasari unaoeleweka kirahisi.',
    importance:
      'Inakusaidia kufanya maamuzi ya kibiashara yanayotokana na takwimu halisi — kujua ni bidhaa zipi zinaongeza faida, zipi hazitoki, na kama biashara inakua kila mwezi.',
    steps: [
      {
        title: 'Fungua sehemu ya Ripoti',
        instruction:
          'Bonyeza "Ripoti" (Reports) kwenye menyu ya pembeni kuona kadi za muhtasari na grafu.',
        highlightLabel: 'Grafu & Takwimu',
      },
      {
        title: 'Chagua kipindi cha muda',
        instruction:
          'Chuja ripoti kulingana na muda unaotaka kukagua ili ulinganishe wiki au miezi tofauti.',
        highlightLabel: 'Kichujio cha Muda',
      },
      {
        title: 'Kagua bidhaa zinazouzwa zaidi na faida',
        instruction:
          'Angalia orodha ya bidhaa zinazotoka kwa wingi (Top Products), mauzo dhidi ya matumizi na faida halisi.',
        highlightLabel: 'Bidhaa Bora',
      },
      {
        title: 'Pakua CSV au bonyeza "Share Report"',
        instruction:
          'Unaweza kupakua ripoti kama CSV kwa Excel, au kubonyeza kitufe cha kijani cha "Share Report" kutuma muhtasari kupitia WhatsApp.',
        highlightLabel: 'CSV & WhatsApp',
      },
    ],
    exampleScenario:
      'Mwisho wa mwezi, Amina anapakua ripoti ya CSV kwa mhasibu wake na anabonyeza "Share Report" kumtumia mshirika wake muhtasari wa mauzo, matumizi na faida ya mwezi.',
    exampleOutcome:
      'Wote wawili wanaona wazi kuwa sabuni na mafuta ya kupikia vilileta 55% ya faida ya mwezi.',
    tips: [
      'Linganiisha ripoti ya mwezi huu na mwezi uliopita ili uone mwenendo wa ukuaji.',
      'Tumia CSV kufanya mahesabu ya ziada au kutunza nakala ya kumbukumbu.',
    ],
    mistakes: [
      'Kufanya maamuzi ya kununua mzigo mpya kwa kukisia badala ya kuangalia ripoti.',
      'Kulinganisha ripoti wakati matumizi ya mwezi hayajakamilika kurekodiwa.',
    ],
  },
  {
    slug: 'subscription',
    sortOrder: 13,
    title: 'Subscription Plans – Mipango ya usajili',
    featureTag: 'Subscription Plans',
    shortDescription:
      'Linganisha mipango ya Free, Basic, Standard na Premium, kagua kikomo cha bidhaa na tuma ombi la kupanda mpango.',
    category: 'ripoti',
    visualKey: 'subscription',
    targetSection: 'subscription',
    targetLabel: 'Fungua Usajili',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Sehemu ya Subscription Plans (Usajili) inaonyesha mpango wako wa sasa wa BIZMASTER TZ, idadi ya bidhaa unazoweza kusajili na chaguo za kupanda mpango biashara yako inapokua.',
    importance:
      'Inakupa uhuru wa kuanza bure (Free Plan) na kupanda kwenda Basic, Standard au Premium pale tu biashara yako inapohitaji bidhaa nyingi zaidi — bila kupoteza data zako.',
    steps: [
      {
        title: 'Kagua mpango wako wa sasa',
        instruction:
          'Fungua "Usajili" (Subscription) kuona mpango uliopo, hali yake na idadi ya bidhaa ulizotumia dhidi ya kikomo chako.',
        highlightLabel: 'Mpango wa Sasa',
      },
      {
        title: 'Linganisha mipango minne',
        instruction:
          'Kagua bei ya TZS, kikomo cha bidhaa na idadi ya watumiaji kwa mipango ya Free, Basic, Standard na Premium. BIZMASTER AI ni bure kwa mipango yote.',
        highlightLabel: 'Jedwali la Mipango',
      },
      {
        title: 'Lipa kwa HaloPesa au Automatic (STK Push)',
        instruction:
          'Chagua mpango unaoutaka kisha ulipe moja kwa moja kwa HaloPesa kwenda 0616085714 (AHMADI SEIF ATHUMANI) na kuweka kumbukumbu ya SMS, au tumia Automatic STK Push ya Stakaba. Ombi la HaloPesa linaonekana moja kwa moja kwa msimamizi ili alithibitishe.',
        highlightLabel: 'HaloPesa / STK Push',
      },
    ],
    exampleScenario:
      'Duka la vifaa vya simu la Juma linafikia kikomo cha bidhaa kwenye Mpango wa Bure. Anafungua Usajili, anachagua "Standard", anatuma malipo kwa HaloPesa 0616085714 na kuingiza kumbukumbu ya SMS.',
    exampleOutcome:
      'Ombi linahifadhiwa kama "Pending" na kuonekana mara moja kwenye paneli ya Admin. Baada ya kuthibitishwa, mpango wa Juma unawashwa na data zake zote zinabaki salama.',
    tips: [
      'Kumbuka kuwa BIZMASTER AI na Mafunzo vinapatikana bure kwenye mipango yote.',
      'Panga kupanda mpango kabla hujafikia 100% ya kikomo cha bidhaa ili usisimame kuongeza mzigo mpya.',
      'Baada ya kutuma HaloPesa, unaweza kubonyeza kitufe cha WhatsApp (+255 616 085 714) kwa uthibitisho wa haraka.',
    ],
    mistakes: [
      'Kutuma ombi la mpango usiokidhi idadi ya bidhaa zako.',
      'Kukosea kuandika kumbukumbu (Transaction ID) kutoka kwenye SMS ya HaloPesa.',
    ],
  },
  {
    slug: 'bizmaster-ai',
    sortOrder: 14,
    title: 'BIZMASTER AI – Msaidizi wa Akili Bandia',
    featureTag: 'BIZMASTER AI',
    shortDescription:
      'Uliza maswali ya biashara kwa Kiswahili au Kiingereza (bure kwa mipango yote) na upate uchambuzi wa data zako halisi.',
    category: 'ripoti',
    visualKey: 'ai',
    targetSection: 'ai',
    targetLabel: 'Fungua BIZMASTER AI',
    estimatedMinutes: 4,
    isFeatured: true,
    meaning:
      'BIZMASTER AI ni msaidizi wa biashara wa akili bandia aliyeko ndani ya BIZMASTER TZ (bure kwa watumiaji wote). Anachambua data zako halisi za mauzo, matumizi, stoo na madeni.',
    importance:
      'Inakupa ushauri wa kibiashara wa haraka kama kuwa na mshauri binafsi wa fedha saa 24 — bila kubuni takwimu ambazo hazipo kwenye database yako.',
    steps: [
      {
        title: 'Fungua BIZMASTER AI',
        instruction:
          'Bonyeza "BIZMASTER AI" kwenye menyu ya pembeni. Utaona salamu na maswali ya pendekezo yaliyopo tayari.',
        highlightLabel: 'Ukurasa wa AI',
      },
      {
        title: 'Chagua swali la pendekezo au andika lako',
        instruction:
          'Bonyeza kadi kama "Biashara yangu inafanyaje?" au andika swali lako kwa Kiswahili au Kiingereza kuhusu mauzo, faida, matumizi, stoo au madeni.',
        highlightLabel: 'Maswali & Kisanduku',
      },
      {
        title: 'Soma uchambuzi wa data halisi',
        instruction:
          'AI inatumia namba halisi za biashara yako pekee. Kama rekodi hazipo bado, itakuambia wazi badala ya kubuni.',
        highlightLabel: 'Majibu ya AI',
      },
      {
        title: 'Hifadhi historia, nakili au anza mazungumzo mapya',
        instruction:
          'Tumia "New Chat" kuanzisha mazungumzo mapya, nakili majibu ya AI au futa mazungumzo ya zamani muda wowote.',
        highlightLabel: 'Historia & Nakili',
      },
    ],
    exampleScenario:
      'Amina anauliza: "Ni wateja gani wanaodaiwa zaidi na nifanye nini?" BIZMASTER AI inasoma rekodi zake za Madeni na kuorodhesha salio halisi na pendekezo la ukumbusho.',
    exampleOutcome:
      'Amina anapanga mpango wa kukusanya madeni matatu makubwa wiki hiyo.',
    tips: [
      'Kadiri unavyorekodi mauzo, matumizi na madeni kwa ukamilifu, ndivyo ushauri wa AI unavyokuwa bora zaidi.',
      'Unaweza kuuliza maswali ya ulinganisho au kuomba mpango wa kuongeza faida.',
    ],
    mistakes: [
      'Kuingiza taarifa za siri za benki au nenosiri kwenye ujumbe wa AI.',
      'Kuuliza AI juu ya data ambazo hujawahi kuzirekodi kwenye BIZMASTER TZ.',
    ],
  },
  {
    slug: 'mipangilio',
    sortOrder: 15,
    title: 'Settings – Mipangilio',
    featureTag: 'Settings',
    shortDescription:
      'Sasisha jina la biashara, simu, eneo, pakia nembo (Logo) ya risiti na hifadhi lugha unayopendelea.',
    category: 'ripoti',
    visualKey: 'settings',
    targetSection: 'settings',
    targetLabel: 'Fungua Mipangilio',
    estimatedMinutes: 3,
    isFeatured: false,
    meaning:
      'Sehemu ya Settings (Mipangilio) ndipo unapodhibiti wasifu wako wa mtumiaji, taarifa za biashara, nembo (logo) na upendeleo wa lugha.',
    importance:
      'Taarifa sahihi hapa zinajionesha moja kwa moja kwenye risiti zako, ujumbe wa WhatsApp na kichwa cha mfumo — zikiimarisha mwonekano wa kitaalamu wa chapa yako.',
    steps: [
      {
        title: 'Fungua sehemu ya Mipangilio',
        instruction:
          'Chagua "Mipangilio" (Settings) kwenye menyu ya pembeni.',
        highlightLabel: 'Ukurasa wa Mipangilio',
      },
      {
        title: 'Sasisha taarifa za biashara na akaunti',
        instruction:
          'Hariri jina lako, jina la biashara, aina, namba ya simu na eneo pale panapobadilika.',
        highlightLabel: 'Taarifa za Biashara',
      },
      {
        title: 'Pakia nembo (Logo) ya duka',
        instruction:
          'Chagua picha safi ya PNG, JPG au WEBP ya nembo yako. Itaonekana kwenye menyu ya pembeni na juu ya risiti zako.',
        highlightLabel: 'Pakia Logo',
      },
      {
        title: 'Hifadhi mabadiliko',
        instruction:
          'Bonyeza Hifadhi. Lugha unayochagua (Kiswahili / English) inahifadhiwa kwenye akaunti yako kwa kudumu.',
        highlightLabel: 'Hifadhi Mabadiliko',
      },
    ],
    exampleScenario:
      'Duka la Amina linahamia mtaa mpya wa Kariakoo na anapata nembo mpya ya duka. Anasasisha eneo na kupakia logo kwenye Mipangilio.',
    exampleOutcome:
      'Kuanzia wakati huo, kila risiti mpya na menyu ya pembeni inaonyesha nembo mpya na anwani sahihi.',
    tips: [
      'Tumia picha ya nembo yenye ukubwa mdogo na msingi safi (mweupe au wa uwazi).',
      'Kagua namba ya simu ya duka mara kwa mara hasa ukibadili laini ya biashara.',
    ],
    mistakes: [
      'Kubadilisha taarifa bila kubonyeza kitufe cha Hifadhi.',
      'Kupakia picha yenye ukubwa mkubwa sana au iliyofifia.',
    ],
  },
  {
    slug: 'malipo-halopesa-stakaba',
    sortOrder: 16,
    title: 'Malipo ya Usajili – HaloPesa & Automatic',
    featureTag: 'HaloPesa Payments',
    shortDescription:
      'Lipia mpango wako kwa simu kupitia HaloPesa 0616085714 (AHMADI SEIF ATHUMANI) au Automatic STK Push na ufuatilie uthibitisho.',
    category: 'ripoti',
    visualKey: 'halopesa-payments',
    targetSection: 'subscription',
    targetLabel: 'Fungua Malipo & Usajili',
    estimatedMinutes: 3,
    isFeatured: true,
    meaning:
      'Huu ni mfumo mpya wa malipo ya simu unaokupa njia mbili rahisi za kulipia mpango wa BIZMASTER TZ: kutuma pesa moja kwa moja kupitia HaloPesa kwenda 0616085714 (AHMADI SEIF ATHUMANI) au kutumia malipo ya Automatic (STK Push kupitia Stakaba).',
    importance:
      'Huitaji kadi ya benki wala kwenda ofisini. Ukishatuma ombi la malipo na kumbukumbu ya SMS, linaingia moja kwa moja kwenye mfumo wa Admin ili lihakikiwe na mpango wako uwashwe kwa usalama.',
    steps: [
      {
        title: 'Chagua Mpango na Muda wa Kulipia',
        instruction:
          'Fungua "Usajili" (Subscription), chagua Basic, Standard au Premium na chagua muda (mwezi 1, miezi 3, 6 au 12). Kiasi cha TZS kitaonekana wazi.',
        highlightLabel: 'Chagua Mpango',
      },
      {
        title: 'Nakili Namba ya HaloPesa & Tuma Pesa',
        instruction:
          'Chagua kichupo cha "HaloPesa 0616085714", bonyeza kunakili namba 0616085714 (jina: AHMADI SEIF ATHUMANI) na tuma kiasi halisi cha TZS kutoka kwenye simu yako.',
        highlightLabel: 'HaloPesa 0616085714',
      },
      {
        title: 'Weka Namba Yako & Kumbukumbu ya SMS',
        instruction:
          'Jaza namba uliyotumia kutuma pesa na kumbukumbu (Transaction ID) kutoka kwenye SMS ya HaloPesa, kisha bonyeza kutuma. Ombi litahifadhiwa kama "Pending" na kwenda kwa Admin.',
        highlightLabel: 'Kumbukumbu ya SMS',
      },
      {
        title: 'Uthibitisho wa Admin au Automatic STK Push',
        instruction:
          'Baada ya Admin kuhakiki malipo yako, utapata arifa na mpango utawaka mara moja. Unaweza pia kutumia kitufe cha WhatsApp (+255 616 085 714) kutuma picha ya SMS, au kuchagua kichupo cha "Automatic (STK Push)".',
        highlightLabel: 'Thibitisho / WhatsApp',
      },
    ],
    exampleScenario:
      'Halima anataka kupanda kwenda mpango wa Basic. Anatuma kiasi sahihi kwenda HaloPesa 0616085714 (AHMADI SEIF ATHUMANI), anaingiza kumbukumbu "HP261227ABCD" na kutuma ombi.',
    exampleOutcome:
      'Admin anaona ombi la Halima pamoja na kumbukumbu ya SMS kwenye paneli yake, analithibitisha na mpango wa Basic unawaka mara moja pamoja na arifa.',
    tips: [
      'Hakikisha jina linaloonekana unapothibitisha kutuma HaloPesa ni AHMADI SEIF ATHUMANI.',
      'Andika kumbukumbu (Transaction ID) kwa usahihi kama ilivyo kwenye SMS.',
      'Kila muamala wa Pending unaonekana kwenye Historia ya Malipo yako chini ya ukurasa wa Usajili.',
    ],
    mistakes: [
      'Kutuma kumbukumbu ya uongo au namba ya muamala isiyo sahihi — ombi litakataliwa.',
      'Kutuma ombi mara mbili kwa kumbukumbu ile ile ya SMS.',
      'Kufuta SMS ya uthibitisho wa HaloPesa kabla mpango haujawaka.',
    ],
  },
  {
    slug: 'kuingia-simu-barua-pepe',
    sortOrder: 17,
    title: 'Kujisajili & Kuingia kwa Simu au Barua Pepe',
    featureTag: 'Phone & Email Login',
    shortDescription:
      'Fungua akaunti mpya kwa jina, namba ya simu, barua pepe na nenosiri, kisha ingia muda wowote kwa simu au barua pepe.',
    category: 'mwanzo',
    visualKey: 'phone-auth',
    targetSection: 'settings',
    targetLabel: 'Fungua Mipangilio',
    estimatedMinutes: 2,
    isFeatured: true,
    meaning:
      'BIZMASTER TZ sasa inatumia usajili na kuingia kwa njia ya moja kwa moja na rahisi zaidi kupitia Namba ya Simu ya Tanzania au Barua Pepe na Nenosiri — bila kuhitaji Google Sign-In.',
    importance:
      'Wafanyabiashara wengi wanapendelea kutumia namba zao za simu za kila siku. Njia hii haina hitilafu za popup za Google na inafanya kazi vizuri kwenye APK ya Android na vivinjari vyote.',
    steps: [
      {
        title: 'Jaza Fomu ya Usajili Mpya',
        instruction:
          'Bonyeza "Jisajili", weka Jina Kamili, Namba ya Simu (mf. 0712 345 678), Barua Pepe na Nenosiri lenye angalau herufi 6.',
        highlightLabel: 'Fomu ya Usajili',
      },
      {
        title: 'Ingia kwa Namba ya Simu au Barua Pepe',
        instruction:
          'Unaporudi tena, unaweza kuandika namba yako ya simu (07... / 06... / +255...) AU barua pepe yako pamoja na nenosiri lako.',
        highlightLabel: 'Simu au Barua Pepe',
      },
      {
        title: 'Sasisha Namba Yako Kwenye Mipangilio',
        instruction:
          'Baada ya kuingia, unaweza kuhariri au kusasisha namba ya simu ya akaunti yako wakati wowote ndani ya ukurasa wa Mipangilio.',
        highlightLabel: 'Mipangilio ya Akaunti',
      },
    ],
    exampleScenario:
      'Mussa amesajili duka lake kwa simu 0655 123 456. Siku nyingine anapofungua app kwenye simu mpya, anaandika tu 0655123456 na nenosiri lake.',
    exampleOutcome:
      'Anaingia moja kwa moja kwenye akaunti yake bila kusumbuka na akaunti ya Google.',
    tips: [
      'Tumia namba yako halisi ya simu ya Tanzania ili uweze kuwasiliana na msaada wa WhatsApp kwa urahisi.',
      'Tunza nenosiri lako mahali salama na usimpe mtu asiyeaminika.',
    ],
    mistakes: [
      'Kuandika namba fupi isiyokamilika wakati wa kujisajili.',
      'Kutafuta kitufe cha Google Sign-In — kimeondolewa kwa ajili ya urahisi na uimara zaidi.',
    ],
  },
  {
    slug: 'chaguo-la-lugha',
    sortOrder: 18,
    title: 'Chaguo la Lugha – Kiswahili Kwanza / English',
    featureTag: 'Language Settings',
    shortDescription:
      'Kila mteja mpya anaanza na Kiswahili moja kwa moja na anaweza kuchagua kuendelea na Kiswahili au kubadili kwenda English.',
    category: 'mwanzo',
    visualKey: 'language-picker',
    targetSection: 'settings',
    targetLabel: 'Fungua Mipangilio',
    estimatedMinutes: 2,
    isFeatured: false,
    meaning:
      'BIZMASTER TZ imejengwa kwa ajili ya wafanyabiashara wa Tanzania, hivyo Kiswahili ndiyo lugha kuu ya mwanzo kwa kila mtumiaji mpya, huku Kiingereza kikiwepo kwa anayependelea.',
    importance:
      'Inamwezesha kila mtumiaji — mwenye duka, mhasibu au mhudumu — kuelewa menyu zote, ripoti, risiti na arifa kwa lugha anayomudu zaidi.',
    steps: [
      {
        title: 'Dirisha la Kukaribisha Mteja Mpya',
        instruction:
          'Unapofungua app kwa mara ya kwanza, dirisha la kuchagua lugha linaonekana likiwa na Kiswahili kama chaguo la kwanza. Chagua Kiswahili au English.',
        highlightLabel: 'Karibu / Chagua Lugha',
      },
      {
        title: 'Badili Lugha Kutoka Kichwani',
        instruction:
          'Muda wowote unapotaka kubadili lugha, bonyeza alama ya dunia (globe) juu kulia kwenye Dashibodi, ukurasa wa mwanzo au ukurasa wa kuingia.',
        highlightLabel: 'Kiteuzi cha Juu',
      },
      {
        title: 'Hifadhi Kwenye Akaunti Yako',
        instruction:
          'Lugha unayochagua inahifadhiwa kwenye akaunti yako ya PostgreSQL ili ukifungua kwenye simu au kompyuta nyingine ikumbukwe moja kwa moja.',
        highlightLabel: 'Hifadhi Otomatiki',
      },
    ],
    exampleScenario:
      'Fatuma anaanza kutumia BIZMASTER TZ kwa Kiswahili. Baadaye anapofanya kazi na mhasibu anayependelea Kiingereza, anabonyeza kiteuzi cha juu na kubadili kwenda English ndani ya sekunde moja.',
    exampleOutcome:
      'Menyu zote, kadi za takwimu na majedwali vinabadilika mara moja bila kupoteza taarifa yoyote.',
    tips: [
      'Unaweza kubadili lugha kati ya Kiswahili na English mara nyingi upendavyo.',
      'Kwa wateja wapya, Kiswahili kinawekwa tayari ili kurahisisha kuanza.',
    ],
    mistakes: [
      'Kudhani kubadili lugha kunafuta data — data zako zote zinabaki salama kabisa.',
    ],
  },
  {
    slug: 'msaada-whatsapp',
    sortOrder: 19,
    title: 'Msaada wa Wateja – WhatsApp (+255 616 085 714)',
    featureTag: 'WhatsApp Support',
    shortDescription:
      'Wasiliana moja kwa moja na timu ya msaada ya BIZMASTER TZ kupitia WhatsApp kwa uthibitisho wa malipo au usaidizi wowote.',
    category: 'ripoti',
    visualKey: 'whatsapp-support',
    targetSection: 'settings',
    targetLabel: 'Fungua Mipangilio',
    estimatedMinutes: 2,
    isFeatured: true,
    meaning:
      'Kipengele cha Msaada wa Wateja (Customer Support) kinakuunganisha moja kwa moja na namba rasmi ya WhatsApp ya BIZMASTER TZ (+255 616 085 714) kutoka sehemu mbalimbali ndani ya app.',
    importance:
      'Ukikwama kwenye jambo lolote, ukihitaji ushauri wa usanidi au ukitaka kutuma picha ya SMS baada ya kulipia HaloPesa, unapata msaada wa haraka wa binadamu halisi kwa Kiswahili.',
    steps: [
      {
        title: 'Bonyeza Kitufe cha Msaada wa WhatsApp',
        instruction:
          'Utakiona kwenye menyu ya pembeni, kichwa cha simu, ukurasa wa Mipangilio (Settings), ukurasa wa kuingia na ndani ya dirisha la Malipo ya Usajili.',
        highlightLabel: 'Msaada / WhatsApp',
      },
      {
        title: 'WhatsApp Inafunguka Moja kwa Moja',
        instruction:
          'Ukibonyeza, WhatsApp inafunguka ikiwa na namba rasmi +255 616 085 714 na ujumbe mfupi ulioandaliwa tayari (pamoja na jina la biashara yako kama ni malipo).',
        highlightLabel: '+255 616 085 714',
      },
      {
        title: 'Eleza Swali au Tuma Picha ya SMS',
        instruction:
          'Andika swali lako kwa Kiswahili au ambatanisha screenshot ya tatizo au SMS ya malipo ya HaloPesa ili upate msaada wa haraka.',
        highlightLabel: 'Tuma Ujumbe',
      },
    ],
    exampleScenario:
      'Baada ya kutuma malipo ya HaloPesa, Joseph anabonyeza "Tuma Uthibitisho WhatsApp" kwenye dirisha la Usajili na kuambatanisha SMS yake.',
    exampleOutcome:
      'Timu ya msaada inapokea taarifa kamili pamoja na kumbukumbu ya malipo na kumwezesha kuanza kutumia mpango wake haraka.',
    tips: [
      'Tuma jina la biashara yako na namba ya simu uliyosajili nayo ili uhudumiwe haraka zaidi.',
      'Kwa msaada wa barua pepe, unaweza pia kuwasiliana na ahmadiseif12@gmail.com kutoka kwenye Mipangilio.',
    ],
    mistakes: [
      'Kutuma namba ya siri (nenosiri/PIN) ya akaunti au simu — timu ya msaada haitakuomba kamwe PIN yako.',
    ],
  },
];
