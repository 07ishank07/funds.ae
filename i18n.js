/**
 * Funds.ae language switch (English / Arabic), shared by every page.
 *
 * What it does
 *  - Adds an "العربية / English" toggle to the top-right of the masthead strip (and to the mobile header on the home page).
 *  - In Arabic mode: sets lang="ar" dir="rtl", loads an Arabic font, and translates the interface (navigation, section
 *    headings, buttons, form labels, footer). News headlines, listings and body copy stay in their original English.
 *  - Remembers the choice in localStorage. "?lang=ar" or "?lang=en" in the URL overrides it.
 *
 * To translate more text, add an exact English string (whitespace collapsed) to T below.
 * Text is matched one text node at a time, so keys must match the visible text exactly.
 */
(function () {
  'use strict';

  var T = {
    // Masthead and navigation
    'Real Estate, Infrastructure & Market Intelligence': 'العقارات والبنية التحتية ومعلومات الأسواق',
    '← Back to Funds.ae home': 'العودة إلى الصفحة الرئيسية لـ Funds.ae →',
    'Discover. Connect. Grow.': 'اكتشف. تواصل. انمُ.',
    'Sunday 27 September 2026': 'الأحد 27 سبتمبر 2026',
    'Top news': 'أبرز الأخبار',
    'Events': 'الفعاليات',
    'Careers': 'الوظائف',
    'Finance Careers': 'الوظائف المالية',
    'Careers in Finance': 'الوظائف في قطاع التمويل',
    'Events & Expos': 'الفعاليات والمعارض',
    'Property News': 'أخبار العقارات',
    'All news': 'كل الأخبار',
    'In partnership with': 'بالشراكة مع',
    'Pillar partner': 'شريك المحور',
    'Beyond Real Estate': 'ما وراء العقارات',
    'SME Funding': 'تمويل الشركات الصغيرة والمتوسطة',
    'All': 'الكل',
    'Funds': 'الصناديق',
    'Private Capital': 'رأس المال الخاص',
    'Business Funding': 'تمويل الأعمال',
    'Wealth': 'الثروات',
    'Markets': 'الأسواق',
    'Flagship': 'الأساسي',
    'Real Estate and Property': 'العقارات والاستثمار العقاري',
    'Funds and Asset Management': 'الصناديق وإدارة الأصول',
    'Private Capital and Investments': 'رأس المال الخاص والاستثمارات',
    'Business Funding and Finance': 'تمويل الأعمال',
    'Wealth Management': 'إدارة الثروات',
    'Markets and Economy': 'الأسواق والاقتصاد',
    'Watch & Learn': 'شاهد وتعلّم',
    'Industry Events': 'فعاليات القطاع',
    'Jobs by location': 'الوظائف حسب الموقع',
    'Top hiring companies': 'أكثر الشركات توظيفًا',
    'View all': 'عرض الكل',
    'Browse jobs by function': 'تصفح الوظائف حسب الوظيفة',
    'Competitive': 'تنافسي',
    'Permanent': 'دائم',
    'Your next move in finance': 'خطوتك التالية في قطاع التمويل',
    'Roles across private equity, venture capital, private credit, banking and fund services.': 'وظائف في الملكية الخاصة ورأس المال الجريء والائتمان الخاص والمصارف وخدمات الصناديق.',
    'View finance jobs': 'تصفح الوظائف المالية',
    'Partner with us': 'شارك معنا',
    'Videos & Podcasts': 'الفيديو والبودكاست',
    'Grants & Funding': 'المنح والتمويل',
    // Grants & Funding page
    'Funding opportunities': 'فرص التمويل',
    'Grants & Funding · UAE': 'المنح والتمويل · الإمارات',
    'Capital for every stage of your business.': 'تمويل لكل مرحلة من مراحل عملك.',
    'Explore grants and funding': 'استكشف المنح والتمويل',
    'Capital for every stage of your business.': 'تمويل لكل مرحلة من مراحل عملك.',
    'SME Grants': 'منح الشركات الصغيرة والمتوسطة',
    'Startup Funding': 'تمويل الشركات الناشئة',
    'Innovation & R&D': 'الابتكار والبحث والتطوير',
    'Technology & AI': 'التكنولوجيا والذكاء الاصطناعي',
    'Green & Sustainability': 'الاستدامة والطاقة النظيفة',
    'Manufacturing & Industry': 'التصنيع والصناعة',
    'Export & Trade Finance': 'تمويل التصدير والتجارة',
    'SME Loans': 'قروض الشركات الصغيرة والمتوسطة',
    'Islamic Finance': 'التمويل الإسلامي',
    'Emirati Founders': 'رواد الأعمال الإماراتيون',
    'Venture & Angel Investment': 'رأس المال الجريء والمستثمرون الملائكيون',
    'Free Zone Support': 'دعم المناطق الحرة',
    'Grants': 'المنح',
    'Loans': 'القروض',
    'Equity and venture': 'الاستثمار في رأس المال',
    'Trade and export finance': 'تمويل التجارة والتصدير',
    'All UAE': 'كل الإمارات',
    'Who can apply': 'من يمكنه التقديم',
    'Details coming soon': 'التفاصيل قريباً',
    'How it works': 'كيف يعمل',
    'Offer funding to UAE businesses?': 'هل تقدّم تمويلاً للشركات في الإمارات؟',
    'List your programme': 'أدرج برنامجك',
    // Hero banner (built-in copy)
    'Daily intelligence on real estate, funds, private capital, business funding, wealth and markets in Dubai and the Gulf.': 'معلومات يومية عن العقارات والصناديق ورأس المال الخاص وتمويل الأعمال والثروات والأسواق في دبي والخليج.',
    'Watch the videos': 'شاهد الفيديوهات',
    'The future of capital': 'مستقبل رأس المال',
    'Capital. Markets. Opportunity.': 'رأس المال. الأسواق. الفرص.',
    'Your window into the global investment landscape.': 'نافذتك على مشهد الاستثمار العالمي.',
    'Explore the latest news': 'استكشف آخر الأخبار',
    'Sponsor': 'الرعاة',
    'About': 'عن الموقع',
    'Contact us': 'اتصل بنا',
    'Contact': 'اتصل بنا',
    // Footer
    'Headlines link to the original publishers.': 'تشير العناوين إلى الناشرين الأصليين.',
    '© 2026 Funds.ae. All rights reserved.': '© 2026 Funds.ae. جميع الحقوق محفوظة.',
    'Terms of Service': 'شروط الخدمة',
    'Privacy Policy': 'سياسة الخصوصية',
    // News column
    'News': 'الأخبار',
    'Business funding and fund news for the UAE and Gulf': 'تمويل الأعمال وأخبار الصناديق في الإمارات والخليج',
    'UAE Stories': 'أخبار الإمارات',
    'Fundraising': 'جمع التمويل',
    'Global Stories': 'أخبار عالمية',
    'GCC Stories': 'أخبار دول الخليج',
    'Podcasts': 'البودكاست',
    'Interviews': 'المقابلات',
    'Watch and listen': 'شاهد واستمع',
    'UAE Top Story': 'أبرز أخبار الإمارات',
    'GCC Top Story': 'أبرز أخبار دول الخليج',
    'International Top Story': 'أبرز الأخبار الدولية',
    'International Stories': 'أخبار دولية',
    // Partner with us page
    'Featured Partner': 'شريك مميز',
    'Partner with Funds.ae': 'شارك مع Funds.ae',
    'View packages': 'اعرض الباقات',
    'Talk to our team': 'تحدث إلى فريقنا',
    'Our readers': 'قراؤنا',
    'Why partner with us': 'لماذا تشارك معنا',
    'Why partner with Funds.ae': 'لماذا تشارك مع Funds.ae',
    'Be seen.': 'كن مرئياً.',
    'Reach the decision-makers': 'الوصول إلى صنّاع القرار',
    'A trusted setting': 'بيئة موثوقة',
    'Seen every day': 'حضور يومي',
    'Focused on your market': 'تركيز على سوقك',
    'Talent and events reach': 'الوصول إلى المواهب والفعاليات',
    'Clear and accountable': 'وضوح ومساءلة',
    'Packages': 'الباقات',
    'Choose your partnership': 'اختر شراكتك',
    'Talk to our partnerships team': 'تحدث إلى فريق الشراكات',
    'Enquire': 'استفسر',
    // Investor-type row
    'Sovereign': 'الصناديق السيادية',
    'Pension': 'صناديق التقاعد',
    'REITs': 'صناديق الاستثمار العقاري',
    'Family Offices': 'المكاتب العائلية',
    'Banks': 'البنوك',
    'Government': 'الحكومة',
    'Endowments': 'الأوقاف',
    // Category bar
    'Top': 'الأبرز',
    'Real Estate Stories': 'أخبار العقارات الرئيسية',
    'Latest': 'الأحدث',
    'Deals': 'الصفقات',
    'People': 'الأشخاص',
    'Private Equity': 'الملكية الخاصة',
    'Sales Trading & Brokerage': 'تداول المبيعات والوساطة',
    'Quantitative Research & Investing': 'البحث والاستثمار الكمي',
    'Corporate & Commercial Banking': 'الخدمات المصرفية للشركات والتجارية',
    'Structured & Trade Finance': 'التمويل المهيكل وتمويل التجارة',
    'Actuarial & Insurance': 'الخدمات الاكتوارية والتأمين',
    'Treasury & Capital Management': 'الخزينة وإدارة رأس المال',
    'Audit & Assurance': 'التدقيق والتأكيد',
    'Venture': 'رأس المال الجريء',
    'Credit': 'الائتمان',
    'Real Estate': 'العقارات',
    'Infrastructure': 'البنية التحتية',
    'Secondaries': 'الصفقات الثانوية',
    'Hedge Funds': 'صناديق التحوط',
    'LPs': 'الشركاء المحدودون',
    'Regulation': 'التنظيم',
    'Providers': 'مزودو الخدمات',
    'UAE Business Grants & Funding Resources': 'المنح ومصادر التمويل لأعمال الإمارات',
    'Business Grants & Funding Resources': 'المنح ومصادر تمويل الأعمال',
    'Funding directory': 'دليل التمويل',
    'UAE Grants & Business Funding Directory': 'دليل المنح وتمويل الأعمال في الإمارات',
    'Government grants, startup support, SME financing, innovation programmes and investment, each linked to the provider\'s own page.': 'منح حكومية ودعم للشركات الناشئة وتمويل للشركات الصغيرة والمتوسطة وبرامج ابتكار واستثمار، كلٌّ منها مرتبط بصفحة الجهة المقدمة.',
    'Browse by group': 'تصفح حسب الفئة',
    'Government grants': 'المنح الحكومية',
    'Startup support': 'دعم الشركات الناشئة',
    'SME financing': 'تمويل الشركات الصغيرة والمتوسطة',
    'Innovation programmes': 'برامج الابتكار',
    'Investment': 'الاستثمار',
    'Non-repayable funding from federal and emirate governments.': 'تمويل غير مسترد من الحكومة الاتحادية وحكومات الإمارات.',
    'Incubators, accelerators and founder packages.': 'حاضنات ومسرّعات وباقات للمؤسسين.',
    'Loans, guarantees, export credit and Islamic finance.': 'قروض وضمانات وائتمان صادرات وتمويل إسلامي.',
    'R&D grants, innovation funds and research programmes.': 'منح البحث والتطوير وصناديق الابتكار وبرامج البحث.',
    'Government-backed venture and co-investment programmes.': 'برامج رأس المال الجريء والاستثمار المشترك المدعومة حكوميًا.',
    'programmes': 'برامج',
    'Search by name, organisation or keyword': 'ابحث بالاسم أو الجهة أو كلمة مفتاحية',
    'Emirate': 'الإمارة',
    'All emirates': 'كل الإمارات',
    'UAE-wide only': 'على مستوى الدولة فقط',
    'Ajman': 'عجمان',
    'Umm Al Quwain': 'أم القيوين',
    'Ras Al Khaimah': 'رأس الخيمة',
    'Fujairah': 'الفجيرة',
    'Business stage': 'مرحلة العمل',
    'Any stage': 'أي مرحلة',
    'Idea': 'فكرة',
    'Startup': 'شركة ناشئة',
    'SME': 'شركة صغيرة أو متوسطة',
    'Scale-up': 'شركة في مرحلة التوسع',
    'Who runs it': 'الجهة المقدمة',
    'Any provider': 'أي جهة',
    'Semi-government': 'شبه حكومية',
    'Free zone': 'منطقة حرة',
    'Development bank': 'بنك تنمية',
    'Bank': 'بنك',
    'Investor': 'مستثمر',
    'University or research': 'جامعة أو جهة بحثية',
    'Featured first': 'المميزة أولًا',
    'A to Z': 'أبجديًا',
    'Recently checked': 'الأحدث تحققًا',
    'Deadline soonest': 'الأقرب موعدًا',
    'Open now': 'مفتوح الآن',
    'Open to non-nationals': 'متاح لغير المواطنين',
    'An emirate also shows the UAE-wide programmes open to businesses there.': 'عند اختيار إمارة تظهر أيضًا البرامج المتاحة على مستوى الدولة.',
    'No programme matches these filters.': 'لا يوجد برنامج يطابق عوامل التصفية هذه.',
    'Run a grant, loan or support programme?': 'تدير برنامج منح أو قروض أو دعم؟',
    'Government bodies, banks, free zones and investors can list their programmes in the directory.': 'يمكن للجهات الحكومية والبنوك والمناطق الحرة والمستثمرين إدراج برامجهم في الدليل.',
    'Official site ↗': 'الموقع الرسمي ↗',
    'UAE nationals only': 'للمواطنين فقط',
    'Browse the UAE funding directory': 'تصفح دليل التمويل في الإمارات',
    'Browse the full directory': 'تصفح الدليل الكامل',
    'Search every programme by emirate, business stage and who runs it.': 'ابحث في كل البرامج حسب الإمارة ومرحلة العمل والجهة المقدمة.',
    'Support': 'دعم',
    'Information only, not financial advice. Funds.ae is not a lender or investor and does not arrange finance. Amounts, terms, deadlines and eligibility are set by each provider and can change: check the provider\'s own page before you apply. "Checked" is the date our editors last compared a listing with that page.': 'للمعلومات فقط وليست نصيحة مالية. Funds.ae ليست جهة إقراض أو استثمار ولا ترتب التمويل. تحدد كل جهة المبالغ والشروط والمواعيد والأهلية وقد تتغير: راجع صفحة الجهة قبل التقديم. "تم التحقق" هو تاريخ آخر مقارنة أجراها محررونا بين الإدراج وتلك الصفحة.',
    'Business Grants & Funding': 'المنح وتمويل الأعمال',
    'Grants, loans, investment and trade finance for UAE businesses, from start-up to scale-up. Every programme links to its official application.': 'منح وقروض واستثمار وتمويل تجاري لشركات الإمارات، من مرحلة التأسيس إلى التوسع. كل برنامج مرتبط بطلبه الرسمي.',
    'Filter the programmes by kind': 'تصفية البرامج حسب النوع',
    'View details': 'عرض التفاصيل',
    'Type': 'النوع',
    'Run a grant, loan or investment programme? Get it listed.': 'تدير برنامج منح أو قروض أو استثمار؟ أدرجه لدينا.',
    'See all': 'عرض كل',
    'programmes →': 'البرامج ←',
    'Residential Estate News': 'أخبار العقارات السكنية',
    'Commercial Real Estate News': 'أخبار العقارات التجارية',
    'Infrastructure News': 'أخبار البنية التحتية',
    'Alternative Real Estate News': 'أخبار العقارات البديلة',
    // All News (frontend_demo/News.dc.html)
    'All News': 'كل الأخبار',
    'Topics on this page': 'مواضيع هذه الصفحة',
    'Funds & Investors': 'الصناديق والمستثمرون',
    'Investment Strategies': 'استراتيجيات الاستثمار',
    'Markets & Economy': 'الأسواق والاقتصاد',
    'Alternatives': 'الاستثمارات البديلة',
    'Residential Real Estate': 'العقارات السكنية',
    'Commercial Real Estate': 'العقارات التجارية',
    'Asset Managers and Funds': 'مديرو الأصول والصناديق',
    'Asset Managers': 'مديرو الأصول',
    'Institutional Investors': 'المستثمرون المؤسسيون',
    'Wealth and Private Banking': 'الثروات والخدمات المصرفية الخاصة',
    'Private Banking': 'الخدمات المصرفية الخاصة',
    'Private Equity and M&A': 'الملكية الخاصة والاندماج والاستحواذ',
    'Gulf Economy': 'اقتصاد الخليج',
    'Banking and Capital Markets': 'البنوك وأسواق المال',
    'Banking': 'البنوك',
    'Business Finance': 'تمويل الشركات',
    'More Residential news': 'المزيد من أخبار العقارات السكنية',
    'More Commercial news': 'المزيد من أخبار العقارات التجارية',
    'More Infrastructure news': 'المزيد من أخبار البنية التحتية',
    'More Hedge Funds news': 'المزيد من أخبار صناديق التحوط',
    'More Alternatives news': 'المزيد من أخبار الاستثمارات البديلة',
    'More Asset Managers news': 'المزيد من أخبار مديري الأصول',
    'More Institutional Investors news': 'المزيد من أخبار المستثمرين المؤسسيين',
    'More Private Banking news': 'المزيد من أخبار الخدمات المصرفية الخاصة',
    'More Family Offices news': 'المزيد من أخبار المكاتب العائلية',
    'More Private Equity news': 'المزيد من أخبار الملكية الخاصة',
    'More Venture Capital news': 'المزيد من أخبار رأس المال الجريء',
    'More Private Credit news': 'المزيد من أخبار الائتمان الخاص',
    'More Gulf Economy news': 'المزيد من أخبار اقتصاد الخليج',
    'More Banking news': 'المزيد من أخبار البنوك',
    'More Grants & Funding news': 'المزيد من أخبار المنح والتمويل',
    'More Business Finance news': 'المزيد من أخبار تمويل الشركات',
    'Become the Funds and Asset Management news partner →': 'كن شريك أخبار الصناديق وإدارة الأصول ←',
    // Real estate news and story pages
    'Real Estate News': 'أخبار العقارات',
    'Real Estate Capital News': 'أخبار رأس المال العقاري',
    'Search': 'بحث',
    'Sort': 'الترتيب',
    'Newest first': 'الأحدث أولاً',
    'Oldest first': 'الأقدم أولاً',
    'Capital Type': 'نوع رأس المال',
    'Asset Class': 'فئة الأصول',
    'Geography': 'المنطقة الجغرافية',
    'Clear filters': 'مسح عوامل التصفية',
    'Load more stories': 'عرض المزيد من القصص',
    'Summary': 'الملخص',
    'Featured': 'مميّز',
    // Sidebar
    'Hiring in UAE finance?': 'توظّف في القطاع المالي بالإمارات؟',
    'Post a role (dummy)': 'انشر وظيفة (تجريبي)',
    'Post a role': 'انشر وظيفة',
    'UAE Careers': 'وظائف الإمارات',
    'Browse roles': 'تصفّح الوظائف',
    'Events and Expos': 'الفعاليات والمعارض',
    'Date': 'التاريخ',
    'Event Type': 'نوع الفعالية',
    'City': 'المدينة',
    'Submit your event': 'أضف فعاليتك',
    'Submit your event (dummy)': 'أضف فعاليتك (تجريبي)',
    'View All': 'عرض الكل',
    'Top Tweets': 'أبرز التغريدات',
    'UAE Thought Leaders and Influencers': 'قادة الفكر والمؤثرون في الإمارات',
    'Career Resources': 'مصادر مهنية',
    'Featured Companies': 'شركات مميزة',
    'Featured Partners': 'شركاء مميزون',
    'Featured event': 'فعالية مميزة',
    'Top voice': 'الصوت الأبرز',
    'Feature your firm': 'اعرض شركتك هنا',
    'Sponsored': 'مموّل',
    'Sponsored Posts': 'منشورات مموّلة',
    'Videos and Podcasts': 'فيديوهات وبودكاست',
    'Subscribe to stay ahead': 'اشترك لتبقى في المقدمة',
    'Subscribe': 'اشترك',
    'Email': 'البريد الإلكتروني',
    'Elite Founding Sponsor': 'الراعي المؤسس المميز',
    'Space available': 'مساحة متاحة',
    'Your firm here': 'شركتك هنا',
    "Put your firm in front of the UAE's GPs, LPs, family offices and fund service providers, every day.": 'اعرض شركتك يوميًا أمام الشركاء العامين والمستثمرين والمكاتب العائلية ومزودي خدمات الصناديق في الإمارات.',
    'Become a founding sponsor': 'كن راعيًا مؤسسًا',
    'Elite Partners': 'شركاء النخبة',
    'Gold Sponsors': 'الرعاة الذهبيون',
    'Learn more': 'اعرف المزيد',
    'Fund research made clearer': 'أبحاث الصناديق أكثر وضوحًا',
    'Grow your UAE portfolio': 'نمِّ محفظتك في الإمارات',
    'Invest with local insight': 'استثمر برؤية محلية',
    'The future of private markets': 'مستقبل الأسواق الخاصة',
    'Connect with GCC capital': 'تواصل مع رأس المال الخليجي',
    // Events table
    'Nov': 'نوفمبر', 'Dec': 'ديسمبر', 'Jan': 'يناير',
    'Dubai': 'دبي', 'Abu Dhabi': 'أبوظبي',
    'Finance week': 'أسبوع التمويل', 'Fintech summit': 'قمة التقنية المالية', 'Technology expo': 'معرض التكنولوجيا',
    'Networking': 'لقاءات تواصل', 'Wealth summit': 'قمة الثروات', 'Sustainability expo': 'معرض الاستدامة',
    'Roundtable': 'طاولة مستديرة', 'Family office summit': 'قمة المكاتب العائلية', 'Digital assets expo': 'معرض الأصول الرقمية',
    // Sub-pages
    'About Funds.ae': 'عن Funds.ae',
    'Our mission': 'مهمتنا',
    'What we cover': 'ما نغطيه',
    'Our team': 'فريقنا',
    'Get in touch': 'تواصل معنا',
    'Contact us (dummy)': 'اتصل بنا (تجريبي)',
    'Send us a message': 'أرسل لنا رسالة',
    'Contact details': 'بيانات الاتصال',
    'Name': 'الاسم',
    'Subject': 'الموضوع',
    'Message': 'الرسالة',
    'Send message (dummy)': 'إرسال الرسالة (تجريبي)',
    'General enquiries': 'الاستفسارات العامة',
    'Press & media': 'الصحافة والإعلام',
    'Partnerships & sponsorship': 'الشراكات والرعاية',
    'Phone': 'الهاتف',
    'Office': 'المكتب',
    'Most popular': 'الأكثر شعبية',
    'Silver Sponsor': 'راعٍ فضي',
    'Gold Sponsor': 'راعٍ ذهبي',
    'Partner': 'شريك',
    'Gold Partner': 'شريك ذهبي',
    'Elite': 'النخبة',
    'Elite Partner': 'شريك النخبة',
    'Get started (dummy)': 'ابدأ الآن (تجريبي)',
    // Partner with us page: Elite Exclusive Partner advert
    'Elite Exclusive Partner': 'الشريك الحصري المميز',
    'One partner only': 'شريك واحد فقط',
    'Exclusive Partnership': 'شراكة حصرية',
    'Elite Partnership': 'شراكة النخبة',
    'Become an Elite Exclusive Partner': 'كن الشريك الحصري المميز',
    'The key sponsor and partner for Funds.ae.': 'الراعي والشريك الرئيسي لـ Funds.ae.',
    'Your firm in the Elite Founding Sponsor banner, under the masthead on the News, story, About, Contact, Post a Job and policy pages': 'شركتك في شريط الراعي المؤسس المميز أسفل الترويسة في صفحات الأخبار والقصص ومن نحن واتصل بنا وأعلن عن وظيفة والسياسات',
    'Everything in the Elite Partner package': 'كل ما في باقة شريك النخبة',
    'Exclusive Elite Sponsor': 'الراعي الحصري المميز',
    'See open roles': 'اطّلع على الوظائف المتاحة',
    'Become the Exclusive Elite Sponsor': 'كن الراعي الحصري المميز',
    'Hiring across portfolio management, risk and operations in DIFC and ADGM.': 'توظيف في إدارة المحافظ والمخاطر والعمليات في مركز دبي المالي العالمي وسوق أبوظبي العالمي.',
    'Exclusive: one partner at a time': 'حصري: شريك واحد في كل مرة',
    'Price': 'السعر',
    'On request': 'عند الطلب',
    '(dummy)': '(تجريبي)',
    'Enquire about Elite Exclusive': 'استفسر عن الشراكة الحصرية',
    // Careers and Events pages
    'Financial Services Jobs': 'وظائف الخدمات المالية',
    // Careers from Sanity: resource kinds, job pages and visa lines
    'Article': 'مقال',
    'Guide': 'دليل',
    'Career tip': 'نصيحة مهنية',
    'External link': 'رابط خارجي',
    'About the role': 'عن الوظيفة',
    'Requirements': 'المتطلبات',
    'Visa sponsorship offered': 'تتوفر كفالة التأشيرة',
    'Must hold own UAE visa': 'يجب أن تكون لديك تأشيرة إماراتية',
    'Remote from abroad': 'عن بُعد من الخارج',
    // Post a job page (frontend_demo/PostJob.dc.html)
    'Post a job': 'انشر وظيفة',
    'Post a financial services job': 'انشر وظيفة في الخدمات المالية',
    "Put your role in front of people following the UAE's private capital, banking, wealth and fintech markets. Every role is reviewed by an editor before it appears on the Careers page.": 'اعرض وظيفتك أمام المتابعين لأسواق رأس المال الخاص والمصارف والثروات والتقنية المالية في الإمارات. يراجع محرر كل وظيفة قبل ظهورها في صفحة الوظائف.',
    'The role': 'الوظيفة',
    'Who is filing': 'مقدّم الطلب',
    'Hiring company': 'الشركة المعلنة',
    'Company website': 'موقع الشركة',
    'Role title': 'المسمى الوظيفي',
    'Work mode': 'نمط العمل',
    'Level': 'المستوى',
    'Regulator': 'الجهة التنظيمية',
    'Apply link': 'رابط التقديم',
    'Salary from': 'الراتب من',
    'Currency': 'العملة',
    'Per': 'لكل',
    'Visa': 'التأشيرة',
    'Role description': 'وصف الوظيفة',
    'Your role': 'منصبك',
    'Work email': 'البريد الإلكتروني للعمل',
    'Send the role for review': 'أرسل الوظيفة للمراجعة',
    'How it works': 'كيف تعمل الخدمة',
    'What we check': 'ما الذي نتحقق منه',
    'Prefer email?': 'تفضّل البريد الإلكتروني؟',
    'The top of the range must be at least the starting salary.': 'يجب ألا يقل الحد الأعلى عن الراتب المبدئي.',
    'Upcoming events': 'الفعاليات القادمة',
    'Event': 'الفعالية',
    'Finance, investment and fintech events across the UAE. Event details are supplied by organisers. Check with the organiser before you travel.': 'فعاليات المال والاستثمار والتقنية المالية في الإمارات. يقدّم المنظمون تفاصيل الفعاليات، فتحقق منهم قبل السفر.',
    'Sponsored events': 'فعاليات مموّلة',
    'Current Opportunities': 'الفرص الحالية',
    'Previous': 'السابق',
    'Next': 'التالي',
    'Top Employers': 'أبرز أصحاب العمل',
    'Apply (dummy)': 'قدّم الآن (تجريبي)',
    'Last updated 27 September 2026 (dummy)': 'آخر تحديث 27 سبتمبر 2026 (تجريبي)',
    'See also our': 'راجع أيضًا',
    // Live data (js/fundsae-connector.js)
    'Demo data': 'بيانات تجريبية',
    'Apply': 'قدّم الآن',
    '1 job': 'وظيفة واحدة',
    '{n} jobs': '{n} وظائف',
    'Show all roles': 'عرض كل الوظائف',
    'Nothing to show yet. Check back soon.': 'لا يوجد ما يُعرض بعد. تحقق لاحقًا.',
    'Feb': 'فبراير', 'Mar': 'مارس', 'Apr': 'أبريل', 'May': 'مايو', 'Jun': 'يونيو',
    'Jul': 'يوليو', 'Aug': 'أغسطس', 'Sep': 'سبتمبر', 'Oct': 'أكتوبر',
    'Sharjah': 'الشارقة',
    // Forms (js/fundsae-forms.js and the form pages)
    'Send message': 'إرسال الرسالة',
    'Get started': 'ابدأ الآن',
    'Sponsorship enquiry': 'طلب رعاية',
    'Company': 'الشركة',
    'Package': 'الباقة',
    'Message (optional)': 'الرسالة (اختياري)',
    'Send enquiry': 'إرسال الطلب',
    'Job title': 'المسمى الوظيفي',
    'Location': 'الموقع',
    'Link to apply': 'رابط التقديم',
    'Employment type (optional)': 'نوع التوظيف (اختياري)',
    'Not specified': 'غير محدد',
    'Your email': 'بريدك الإلكتروني',
    'Send role for review': 'إرسال الوظيفة للمراجعة',
    'Event name': 'اسم الفعالية',
    'Start date': 'تاريخ البدء',
    'End date (optional)': 'تاريخ الانتهاء (اختياري)',
    'Event website (optional)': 'موقع الفعالية (اختياري)',
    'Organiser': 'الجهة المنظمة',
    'Send event for review': 'إرسال الفعالية للمراجعة',
    'Sending…': 'جارٍ الإرسال…',
    'Thank you. Your message has been sent.': 'شكرًا لك. تم إرسال رسالتك.',
    'Thank you for subscribing.': 'شكرًا لاشتراكك.',
    'Thank you. Our partnerships team will be in touch.': 'شكرًا لك. سيتواصل معك فريق الشراكات.',
    'Thank you. We will review your event before it is listed.': 'شكرًا لك. سنراجع فعاليتك قبل نشرها.',
    'Thank you. We will review the role before it is listed.': 'شكرًا لك. سنراجع الوظيفة قبل نشرها.',
    'This demo site does not send forms yet. Nothing was sent.': 'هذا موقع تجريبي لا يرسل النماذج بعد. لم يُرسل أي شيء.',
    'Please check the highlighted fields.': 'يرجى مراجعة الحقول المحددة.',
    'Too many attempts. Please wait a few minutes and try again.': 'محاولات كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مجددًا.',
    'Your message is too long. Please shorten it.': 'رسالتك طويلة جدًا. يرجى اختصارها.',
    'Something went wrong. Please try again later.': 'حدث خطأ ما. يرجى المحاولة لاحقًا.',
    'The end date must be on or after the start date.': 'يجب أن يكون تاريخ الانتهاء في يوم البدء أو بعده.',
    // Field messages from the API (backend/src/validation/validate.js)
    'This field is required.': 'هذا الحقل مطلوب.',
    'Enter a valid email address.': 'أدخل بريدًا إلكترونيًا صحيحًا.',
    'Enter a link that starts with https://': 'أدخل رابطًا يبدأ بـ https://',
    'Enter a public website address.': 'أدخل عنوان موقع عام.',
    'Choose one of the listed options.': 'اختر أحد الخيارات المتاحة.',
    // Home page sections (this.html)
    'Top News': 'أبرز الأخبار',
    // GCC Fund Tracker status labels
    'Launched': 'أُطلق',
    'Raising': 'قيد جمع الأموال',
    'First close': 'الإغلاق الأول',
    'Interim close': 'إغلاق مرحلي',
    'Final close': 'الإغلاق النهائي',
    'Real Estate & Infrastructure': 'العقارات والبنية التحتية',
    'Funds & Private Capital': 'الصناديق ورأس المال الخاص',
    'GCC Economy & Market Intelligence': 'اقتصاد الخليج ومعلومات الأسواق',
    'GCC Economy': 'اقتصاد الخليج',
    // 04 Funds Update (this.html and fundsae-connector.js)
    'Funds Update': 'مستجدات الصناديق',
    'On this page:': 'في هذه الصفحة:',
    'Find Funding': 'ابحث عن تمويل',
    'Grants, loans, equity and trade finance for UAE businesses. Choose a type to filter the list.': 'منح وقروض واستثمار وتمويل تجارة للشركات في الإمارات. اختر نوعًا لتصفية القائمة.',
    'All private capital news →': 'كل أخبار رأس المال الخاص ←',
    // Sponsor spots on Find Funding (GrantsFunding.dc.html); sponsor names stay as written.
    'Grants & Funding sponsor': 'راعي المنح والتمويل',
    'Funds Update sponsor': 'راعي مستجدات الصناديق',
    'Sponsored by': 'برعاية',
    'Get help with your application': 'احصل على مساعدة في طلبك',
    'Firms that help UAE businesses prepare for funding.': 'شركات تساعد الأعمال في الإمارات على الاستعداد للتمويل.',
    'Visit website': 'زيارة الموقع',
    'Example sponsor: ask us about this spot': 'راعٍ توضيحي: اسألنا عن هذه المساحة',
    'Fund launches, closes and capital targets across the GCC, from public announcements.': 'إطلاق الصناديق وإغلاقاتها وأهدافها الرأسمالية في دول الخليج، من الإعلانات العامة.',
    'Funds tracked': 'صناديق نتابعها',
    'From public announcements': 'من الإعلانات العامة',
    'Raising now': 'تجمع الأموال الآن',
    'Raising, first or interim close': 'جمع أموال أو إغلاق أول أو مرحلي',
    'Launched, last 90 days': 'أُطلقت في آخر 90 يومًا',
    'Target capital tracked': 'رأس المال المستهدف',
    'Targets, not money raised': 'أهداف، وليست أموالًا مجموعة',
    'Capital raised (disclosed)': 'رأس المال المجموع (المعلن)',
    'Only where announced': 'حيث أُعلن فقط',
    'Sample figures': 'أرقام تجريبية',
    'Worked out from the funds below, from public announcements. Not a complete record of the market.': 'محسوبة من الصناديق أدناه، من الإعلانات العامة. ليست سجلًا كاملًا للسوق.',
    'How we count': 'كيف نحسب',
    'Raising now counts funds raising or past a first or interim close. Dollar totals convert AED, SAR, QAR, BHD and OMR at their fixed US dollar pegs; funds in other currencies, such as KWD, stay out of them. Capital raised adds only the amounts managers have announced.': 'تشمل «تجمع الأموال الآن» الصناديق التي تجمع الأموال أو تجاوزت إغلاقًا أول أو مرحليًا. تُحوَّل المبالغ بالدرهم والريال السعودي والريال القطري والدينار البحريني والريال العماني إلى الدولار بأسعار الربط الثابتة، وتُستبعد الصناديق بعملات أخرى مثل الدينار الكويتي. ولا يُحتسب من رأس المال المجموع إلا ما أعلنه المديرون.',
    'Funds left out of the dollar totals:': 'صناديق مستبعدة من مجاميع الدولار:',
    'Filter by country': 'تصفية حسب الدولة',
    'Saudi Arabia': 'السعودية',
    'Qatar': 'قطر',
    'Kuwait': 'الكويت',
    'Bahrain': 'البحرين',
    'Oman': 'عُمان',
    'Asset class': 'فئة الأصول',
    'Raised': 'المبلغ المجموع',
    'Updated': 'آخر تحديث',
    'Not disclosed': 'غير معلن',
    'Each fund links to its source announcement.': 'كل صندوق يرتبط بإعلانه الأصلي.',
    'All news →': 'كل الأخبار ←',
    'Source ↗': 'المصدر ↗',
    'Since 22 Sep 2026': 'منذ 22 سبتمبر 2026',
    'List your event →': 'أضف فعاليتك ←',
    'Hosting a conference, forum or summit in the GCC?': 'هل تنظم مؤتمرًا أو منتدى أو قمة في دول الخليج؟',
    'January': 'يناير', 'February': 'فبراير',
    'Visit event page': 'صفحة الفعالية',
    'Add to calendar': 'أضف إلى التقويم',
    'See all events': 'كل الفعاليات',
    'No upcoming events yet. Check back soon.': 'لا توجد فعاليات قادمة حتى الآن. عد قريبًا.',
    'Who’s Hiring in Private Capital?': 'من يوظّف في رأس المال الخاص؟',
    'Each role opens on the employer’s own site.': 'يُفتح كل دور على موقع جهة العمل نفسها.',
    'Editor\'s selection': 'اختيار المحرر',
    'Top stories': 'أهم القصص',
    'Find funding for your UAE business': 'اعثر على تمويل لشركتك في الإمارات',
    'Loans, grants and guarantees for UAE businesses, with the latest news on the funds investing here.': 'قروض ومنح وضمانات للشركات في الإمارات، مع آخر أخبار الصناديق المستثمرة هنا.',
    'See funding programmes': 'اعرض برامج التمويل',
    'Free to use': 'مجاني',
    'Links to official pages': 'روابط إلى الصفحات الرسمية',
    'Every listing shows when it was checked': 'كل برنامج يبيّن تاريخ آخر تحقق منه',
    'Funding programmes': 'برامج التمويل',
    'See all programmes →': 'كل البرامج ←',
    'Grants, loans, investment and trade finance for UAE businesses, from start-up to scale-up.': 'منح وقروض واستثمار وتمويل تجاري للشركات في الإمارات، من التأسيس إلى التوسع.',
    'Sample': 'نموذج',
    'Sample funds': 'صناديق تجريبية',
    'Official page': 'الصفحة الرسمية',
    'Advertisement': 'إعلان',
    'Visit website ↗': 'زيارة الموقع ↗',
    'Browse by type': 'تصفّح حسب النوع',
    'Working capital, equipment and soft loans': 'رأس مال عامل ومعدات وقروض ميسّرة',
    'Grants for established businesses across all sectors': 'منح للشركات القائمة في جميع القطاعات',
    'Pre-seed and early-stage funding for new founders': 'تمويل ما قبل التأسيس والمراحل المبكرة للمؤسسين الجدد',
    'Sharia-compliant Murabaha and Ijara funding': 'تمويل بالمرابحة والإجارة متوافق مع الشريعة',
    'Programmes for UAE nationals starting a business': 'برامج لمواطني الإمارات الراغبين في تأسيس شركة',
    'Packages and finance from UAE free zones': 'باقات وتمويل من المناطق الحرة في الإمارات',
    'Gulf economy': 'اقتصاد الخليج',
    'Growth': 'النمو',
    'Inflation': 'التضخم',
    'Growth is real GDP; inflation is consumer prices.': 'النمو هو الناتج المحلي الحقيقي، والتضخم هو أسعار المستهلك.',
    // Page banners (All News, Jobs, Watch & Learn) and the Watch & Learn sections.
    'Fund and business news for the Gulf': 'أخبار الصناديق والأعمال في الخليج',
    'Real estate, funds, wealth, private capital, markets and business funding, all on one page.': 'العقارات والصناديق والثروات ورأس المال الخاص والأسواق وتمويل الأعمال، كلها في صفحة واحدة.',
    'Browse by topic': 'تصفّح حسب الموضوع',
    'Every story links to its publisher': 'كل خبر يرتبط بناشره الأصلي',
    'Jobs and internships in Gulf finance': 'وظائف وتدريب في قطاع المال الخليجي',
    'Open roles at the Gulf’s funds, managers and advisers.': 'وظائف متاحة لدى صناديق الخليج ومديريها ومستشاريها.',
    'Each role opens on the employer’s own site': 'تُفتح كل وظيفة على موقع جهة العمل نفسها',
    'Watch and learn from Gulf private capital': 'شاهد وتعلّم من رأس المال الخاص في الخليج',
    'Videos, podcasts, interviews and events.': 'فيديوهات وبودكاست ومقابلات وفعاليات.',
    'Watch the latest': 'شاهد الأحدث',
    'Videos': 'الفيديوهات',
    'Sponsored · demo': 'مموّل · تجريبي',
    'No stories yet. Check back soon.': 'لا توجد أخبار بعد. عد قريبًا.',
    'All podcasts →': 'كل البودكاست ←',
    'All interviews →': 'كل المقابلات ←',
    'News clips, interviews and documentaries.': 'مقاطع إخبارية ومقابلات وأفلام وثائقية.',
    'Audio episodes, each with its own episode page.': 'حلقات صوتية، لكل منها صفحتها الخاصة.',
    'CEOs, investors, developers and fund managers.': 'رؤساء تنفيذيون ومستثمرون ومطورون ومديرو صناديق.',
    'Conferences, panel discussions and webinars.': 'مؤتمرات وحلقات نقاش وندوات عبر الإنترنت.',
    'Developer': 'مطوّر',
    'Fund manager': 'مدير صندوق',
    'CEO': 'رئيس تنفيذي',
    'Panel discussion': 'حلقة نقاش',
    'Conference keynote': 'كلمة رئيسية',
    'Webinar': 'ندوة عبر الإنترنت',
    'Fireside chat': 'جلسة حوارية',
    'Coming soon': 'قريبًا',
    'New videos and podcasts are coming soon.': 'فيديوهات وبودكاست جديدة قريبًا.',
    'Fund News': 'أخبار الصناديق',
    // Story and fund labels from the API.
    'Private credit': 'الائتمان الخاص',
    'Private equity': 'الملكية الخاصة',
    'Venture capital': 'رأس المال الجريء',
    'Real estate': 'العقارات',
    'Hedge fund': 'صندوق تحوّط',
    'Hedge funds': 'صناديق التحوّط',
    'Fund of funds': 'صندوق الصناديق',
    'Data Centres': 'مراكز البيانات',
    'Industrial & Logistics': 'الصناعي واللوجستي',
    'Infrastructure & Energy': 'البنية التحتية والطاقة',
    'Residential & Multifamily': 'السكني',
    'Student Accommodation': 'سكن الطلاب',
    'Healthcare & Life Sciences': 'الرعاية الصحية وعلوم الحياة',
    'Hospitality & Hotels': 'الضيافة والفنادق',
    'Senior Living': 'سكن كبار السن',
    'Mixed-Use': 'متعدد الاستخدامات',
    'Land & Development': 'الأراضي والتطوير',
    'Alternative Real Estate': 'العقارات البديلة',
    'Retail': 'التجزئة',
    'Grants and funding': 'المنح والتمويل',
    'Business finance': 'تمويل الأعمال',
    'Family offices': 'المكاتب العائلية',
    'Pension funds': 'صناديق التقاعد',
    'Sovereign wealth': 'الثروة السيادية',
    'Wealth management': 'إدارة الثروات',
    'Commercial real estate': 'العقارات التجارية',
    'Residential real estate': 'العقارات السكنية',
    'AI and technology': 'الذكاء الاصطناعي والتقنية',
    'IPOs and listings': 'الاكتتابات والإدراجات',
    'Fund launches and closes': 'إطلاق الصناديق وإغلاقها',
    'GCC economy': 'اقتصاد الخليج',
    'Energy': 'الطاقة',
    'Alternative investments': 'الاستثمارات البديلة',
    'All News →': 'كل الأخبار ←',
    'Editor’s selection': 'اختيار المحرر',
    'Get the funds briefing': 'احصل على موجز الصناديق',
    'Fund news and open funding programmes, in one free email.': 'أخبار الصناديق وبرامج التمويل المفتوحة، في رسالة مجانية واحدة.',
    'Latest by country': 'الأحدث حسب الدولة',
    'All funds →': 'كل الصناديق ←',
    'Fund': 'الصندوق',
    'Stage': 'المرحلة',
    'Figures as reported in public announcements.': 'الأرقام كما وردت في الإعلانات العامة.',
    'Show more roles': 'عرض المزيد من الوظائف',
    'All videos →': 'كل الفيديوهات ←',
    'Next major event': 'الفعالية الكبرى القادمة',
    'Coming up': 'الفعاليات القادمة',
    'Latest news': 'آخر الأخبار',
    'Filter the headlines by country': 'تصفية العناوين حسب الدولة',
    'No stories from this country yet. Check back soon.': 'لا توجد أخبار من هذه الدولة بعد. عد قريبًا.',
    'More news': 'المزيد من الأخبار',
    'Intelligence': 'تحليلات',
    'Opportunities': 'فرص',
    'UAE': 'الإمارات',
    'GCC': 'الخليج',
    'International': 'دولي',
    'Residential': 'سكني',
    'Commercial': 'تجاري',
    'Alternative Assets': 'أصول بديلة',
    'Venture Capital': 'رأس المال الجريء',
    'Private Credit': 'الائتمان الخاص',
    'Fund Management': 'إدارة الصناديق',
    'GCC Fund Tracker': 'متتبع صناديق الخليج',
    'Fund and manager': 'الصندوق والمدير',
    'Strategy': 'الاستراتيجية',
    'Target': 'المستهدف',
    'Raised so far': 'ما جُمع حتى الآن',
    'Status': 'الحالة',
    'Show all': 'عرض الكل',
    'Markets & regulation': 'الأسواق والتنظيم',
    'Country': 'الدولة',
    'Industry': 'القطاع',
    'Industry Voices': 'أصوات القطاع',
    'All events →': 'كل الفعاليات ←',
    'Post a job →': 'انشر وظيفة ←',
    'Amount': 'المبلغ',
    'Available in': 'متاح في',
    'Deadline': 'الموعد النهائي',
    'Open all year': 'متاح طوال العام',
    'Funds.ae original': 'من إنتاج Funds.ae',
    'Read story →': 'اقرأ القصة ←',
    'Search the headlines': 'ابحث في العناوين',
    'Gathered from our checked news sources and sorted by our editors. Every story links to its original publisher.': 'نجمعها من مصادر أخبار موثوقة ويرتبها محررونا. كل قصة ترتبط بناشرها الأصلي.',
    'The day\'s Gulf private capital news, every weekday morning.': 'أخبار رأس المال الخاص في الخليج، صباح كل يوم عمل.',
    'Your work email': 'بريدك الإلكتروني للعمل',
    'All real estate news →': 'كل أخبار العقارات ←',
    'Housing, build-to-rent and residential developments.': 'الإسكان والبناء بغرض التأجير والمشاريع السكنية.',
    'Offices, retail, hotels, industrial, logistics and warehouses.': 'المكاتب والتجزئة والفنادق والصناعة والخدمات اللوجستية والمستودعات.',
    'Ports, transport, energy, utilities and data centres.': 'الموانئ والنقل والطاقة والمرافق ومراكز البيانات.',
    'Specialised assets and emerging property sectors.': 'الأصول المتخصصة وقطاعات العقار الناشئة.',
    'Also': 'أيضًا',
    'No stories of this kind yet. Check back soon.': 'لا توجد قصص من هذا النوع بعد. عد قريبًا.',
    'All Funds & Private Capital news →': 'كل أخبار الصناديق ورأس المال الخاص ←',
    'Open the directory →': 'افتح الدليل ←',
    'Funding: money for your business': 'التمويل: أموال لشركتك',
    'Support: help other than direct funding': 'الدعم: مساعدة غير التمويل المباشر',
    'Each programme is checked against the provider\'s own page. A card shows when we last checked it.': 'نراجع كل برنامج على صفحة الجهة المقدّمة نفسها، وتُظهر البطاقة تاريخ آخر مراجعة.',
    'Grant': 'منحة',
    'Loan': 'قرض',
    'Equity': 'حصص ملكية',
    'Trade finance': 'تمويل تجاري',
    'UAE-wide': 'على مستوى الإمارات',
    'Details': 'التفاصيل',
    'Apply ↗': 'قدّم ↗',
    'Markets →': 'الأسواق ←',
    'Investment data · last 90 days': 'بيانات الاستثمار · آخر 90 يومًا',
    'raised by tracked GCC funds (US$, Gulf currencies at their dollar pegs)': 'جمعتها صناديق الخليج المتتبَّعة (بالدولار، والعملات الخليجية بسعر ربطها بالدولار)',
    'fund closes announced': 'إغلاقات صناديق معلنة',
    'funds raising now': 'صناديق تجمع الأموال الآن',
    'From the GCC Fund Tracker': 'من متتبع صناديق الخليج',
    'Month': 'الشهر',
    'Become a featured partner →': 'كن شريكًا مميزًا ←',
    'The people shaping Gulf finance conversations, chosen by our editors.': 'الأشخاص الذين يصنعون حوارات المال في الخليج، يختارهم محررونا.',
    'All videos & podcasts →': 'كل الفيديوهات والبودكاست ←',
    'From public announcements · each fund links to its source': 'من الإعلانات العامة · كل صندوق يرتبط بمصدره',
    '(demo data)': '(بيانات تجريبية)',
    'Source:': 'المصدر:',
    'IMF projections for': 'توقعات صندوق النقد الدولي لعام',
    'Real GDP': 'الناتج المحلي الحقيقي',
    'Consumer prices': 'أسعار المستهلك',
    'Jobs & Internships': 'الوظائف والتدريب',
    'Contact us →': 'اتصل بنا ←',
    'Jobs': 'الوظائف',
    'All jobs →': 'كل الوظائف ←',
    'Sample roles': 'وظائف تجريبية',
    'No open roles right now. Check back soon.': 'لا توجد وظائف متاحة حاليًا. عد قريبًا.',
    'Hiring in private capital? Tell us about your role.': 'هل توظّف في قطاع رأس المال الخاص؟ أخبرنا عن الوظيفة.',
    'Find your next role, or your first one, at the Gulf’s funds, managers and advisers.': 'اعثر على وظيفتك التالية، أو الأولى، لدى صناديق الخليج ومديريها ومستشاريها.',
    'Graduate & Internship Opportunities': 'فرص الخريجين والتدريب',
    'View all →': 'عرض الكل ←',
    'For students and recent graduates.': 'للطلاب والخريجين الجدد.',
    'See all graduate roles': 'كل فرص الخريجين',
    'Hiring in private capital?': 'هل توظّف في رأس المال الخاص؟',
    'List your roles →': 'أدرج وظائفك ←',
    'Closes': 'آخر موعد',
    'Post an internship →': 'انشر فرصة تدريب ←',
    'Show all opportunities': 'عرض كل الفرص',
    'Graduate': 'خريجون',
    'Internship': 'تدريب',
    'Top Videos': 'أبرز الفيديوهات',
    'Build your skills with short videos and podcasts from people in the industry.': 'طوّر مهاراتك عبر فيديوهات وبودكاست قصيرة من أهل القطاع.',
    'Sponsored items are always labelled.': 'المواد المموّلة موسومة دائمًا.',
    'Partner with us →': 'شارك معنا ←',
    'Watch now': 'شاهد الآن',
    'Listen now': 'استمع الآن',
    'Video': 'فيديو',
    'Podcast': 'بودكاست',
    'Interview': 'مقابلة',
    'Grow your network at industry events across the GCC.': 'وسّع شبكة علاقاتك في فعاليات القطاع في أنحاء دول الخليج.',
    'Riyadh': 'الرياض',
    'Doha': 'الدوحة',
    'Manama': 'المنامة',
    'Muscat': 'مسقط',
    'Kuwait City': 'مدينة الكويت',
  };

  // aria-label values such as "Sections", "Footer" and "Funds.ae home" are used as CSS/JS selectors, so they are never translated.
  var ATTRS = ['placeholder', 'aria-label', 'title'];
  var ATTR_T = {
    'Search news, funds and firms': 'ابحث في الأخبار والصناديق والشركات',
    'Search Funds.ae': 'ابحث في Funds.ae',
    'Search': 'بحث',
    'Open menu': 'فتح القائمة',
    'Elite Founding Sponsor': 'الراعي المؤسس المميز',
    'Your name (dummy)': 'اسمك (تجريبي)',
    'Write your message here (dummy)': 'اكتب رسالتك هنا (تجريبي)',
    "What's this about? (dummy)": 'ما موضوع رسالتك؟ (تجريبي)',
    'Your name': 'اسمك',
    "What's this about?": 'ما موضوع رسالتك؟',
    'Write your message here': 'اكتب رسالتك هنا',
    'e.g. DIFC, Dubai': 'مثال: مركز دبي المالي العالمي، دبي',
    'e.g. Roundtable': 'مثال: طاولة مستديرة',
    'Previous month': 'الشهر السابق',
    'Next month': 'الشهر التالي',
    'Search headlines': 'ابحث في العناوين',
    'Your work email': 'بريدك الإلكتروني للعمل',
  };

  var FONT_URL = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600&display=swap';
  var lang = 'en';
  var applying = false;

  function readPref() {
    var q = /[?&]lang=(ar|en)\b/.exec(location.search);
    try {
      if (q) { localStorage.setItem('funds-lang', q[1]); return q[1]; }
      return localStorage.getItem('funds-lang') === 'ar' ? 'ar' : 'en';
    } catch (e) { return q ? q[1] : 'en'; }
  }
  function savePref(v) { try { localStorage.setItem('funds-lang', v); } catch (e) { /* private mode: choice lasts for this page only */ } }

  /** Translate an English UI string for the current language (used by page scripts that write their own text). */
  window.__fundsTr = function (s) { return lang === 'ar' && T[s] ? T[s] : s; };
  window.__fundsLang = function () { return lang; };

  function key(s) { return s.replace(/\s+/g, ' ').trim(); }

  function translateNode(n) {
    if (n.__fx_orig !== undefined) {
      // Already translated. Re-translate only if the page wrote new English text over it.
      if (T[key(n.nodeValue)] === undefined) return;
    }
    var k = key(n.nodeValue);
    if (!k || T[k] === undefined) return;
    n.__fx_orig = n.__fx_orig !== undefined ? n.__fx_orig : n.nodeValue;
    n.nodeValue = n.nodeValue.replace(k, T[k]);
  }
  function translateAttrs(el) {
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (v == null) return;
      var orig = el.getAttribute('data-fx-orig-' + a);
      var src = orig != null ? orig : v;
      if (ATTR_T[src] === undefined) return;
      if (orig == null) el.setAttribute('data-fx-orig-' + a, v);
      el.setAttribute(a, ATTR_T[src]);
    });
  }
  function walk(root, fn, attrFn) {
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.nodeName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    var n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) fn(n); else attrFn(n);
    }
  }
  function revert(root) {
    walk(root, function (n) {
      if (n.__fx_orig !== undefined) { n.nodeValue = n.__fx_orig; delete n.__fx_orig; }
    }, function (el) {
      ATTRS.forEach(function (a) {
        var orig = el.getAttribute('data-fx-orig-' + a);
        if (orig != null) { el.setAttribute(a, orig); el.removeAttribute('data-fx-orig-' + a); }
      });
    });
  }

  var CSS =
    /* Toggle button: quiet mono text, like the rest of the masthead strip */
    '.fx-lang{font:500 14px/1 "IBM Plex Sans Arabic","Segoe UI",Tahoma,"Inter",sans-serif;letter-spacing:0;text-transform:none;background:none;border:0;padding:2px 0;margin:0;color:#0B2540;cursor:pointer;justify-self:end;white-space:nowrap}' +
    '.fx-lang:hover{color:#0B7A5E;text-decoration:underline;text-underline-offset:3px}' +
    '.fx-lang:focus-visible{outline:2px solid #0B7A5E;outline-offset:2px}' +
    '.fx-lang-m{font:600 14px/1 "Inter",sans-serif;background:none;border:0;color:#F3F6F9;height:44px;padding:0 10px;cursor:pointer}' +
    /* Arabic mode: font, no forced caps or letter-spacing (both break Arabic letter joining) */
    'html[lang="ar"] body,html[lang="ar"] body *:not(svg):not(svg *):not(a[aria-label="Funds.ae home"] *):not(.foot-brand *){font-family:"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif!important;letter-spacing:0!important;text-transform:none!important}' +
    'html[lang="ar"] body{line-height:1.7}' +
    /* Arabic needs a larger size than the 11px mono labels it replaces */
    'html[lang="ar"] :is(.topline,.fx-topline,label,.label-row,.events-headings,[data-city-heading],.updated){font-size:13px!important}' +
    /* Emails and phone numbers keep left-to-right order but sit on the right edge */
    'html[dir="rtl"] .contact-item .value{direction:ltr;text-align:right}' +
    /* English text inside the Arabic layout keeps its own word order (punctuation stays put) but aligns to the right edge */
    'html[dir="rtl"] :is(p,h2,h3){unicode-bidi:plaintext;text-align:right}' +
    'html[dir="rtl"] li a,html[dir="rtl"] .news article a{unicode-bidi:plaintext}' +
    /* Mirror the few places that use physical left/right */
    'html[dir="rtl"] .foot-nav{margin-left:0;margin-right:auto}' +
    'html[dir="rtl"] .topline>:last-child,html[dir="rtl"] .fx-topline>:last-child{text-align:left}' +
    'html[dir="rtl"] .fx-lang{justify-self:start}' +
    'html[dir="rtl"] section ul{margin:10px 20px 0 0}' +
    'html[dir="rtl"] [data-city-heading] span:last-child,html[dir="rtl"] section[aria-labelledby="events-title"] ul>li>span:last-child{text-align:left!important}' +
    'html[dir="rtl"] .events-headings span:last-child,html[dir="rtl"] .events-list .city{text-align:left}' +
    'html[dir="rtl"] .hdr-search svg{left:auto!important;right:14px}' +
    'html[dir="rtl"] #home-search{padding:0 42px 0 14px!important}' +
    '@media (min-width:981px){html[dir="rtl"] main.wrap>aside{border-left:0!important;border-right:1px solid var(--fx-line);padding-left:0!important;padding-right:var(--fx-col-gap)}}' +
    '@media (min-width:861px){html[dir="rtl"] .page>aside{border-left:0;border-right:1px solid var(--line);padding-left:0;padding-right:28px}}';

  function ensureStyle() {
    if (document.getElementById('fx-i18n-style')) return;
    var st = document.createElement('style');
    st.id = 'fx-i18n-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function ensureFont() {
    if (document.getElementById('fx-i18n-font')) return;
    var l = document.createElement('link');
    l.id = 'fx-i18n-font';
    l.rel = 'stylesheet';
    l.href = FONT_URL;
    document.head.appendChild(l);
  }

  function updateButtons() {
    var toArabic = lang !== 'ar';
    document.querySelectorAll('.fx-lang, .fx-lang-m').forEach(function (b) {
      b.textContent = toArabic ? 'العربية' : 'English';
      b.setAttribute('lang', toArabic ? 'ar' : 'en');
      b.setAttribute('aria-label', toArabic ? 'Switch language to Arabic' : 'التبديل إلى الإنجليزية');
      b.setAttribute('data-fx-orig-aria-label', b.getAttribute('aria-label'));
    });
  }

  function apply(next) {
    applying = true;
    lang = next;
    var de = document.documentElement;
    de.setAttribute('lang', lang);
    de.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    if (lang === 'ar') {
      ensureFont();
      walk(document.body, translateNode, translateAttrs);
    } else {
      revert(document.body);
    }
    updateButtons();
    if (typeof window.__fundsRelang === 'function') window.__fundsRelang();
    applying = false;
  }

  /** Put the toggle in the header's language slot (.fxb-lang, every screen size); older layouts: the masthead strip's
   *  right-hand slot, plus a compact copy in the mobile header. */
  function mountButtons() {
    var slot = document.querySelector('.fxb-lang') || document.querySelector('.fx-topline > span:last-child, .topline > span:last-child');
    if (slot && !slot.querySelector('.fx-lang')) {
      slot.removeAttribute('aria-hidden');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fx-lang';
      b.addEventListener('click', function () { var n = lang === 'ar' ? 'en' : 'ar'; savePref(n); apply(n); });
      slot.appendChild(b);
    }
    var mobile = !document.querySelector('.fxb-lang') && document.querySelector('header.m-only > div:last-child');
    if (mobile && !mobile.querySelector('.fx-lang-m')) {
      var m = document.createElement('button');
      m.type = 'button';
      m.className = 'fx-lang-m';
      m.addEventListener('click', function () { var n = lang === 'ar' ? 'en' : 'ar'; savePref(n); apply(n); });
      mobile.insertBefore(m, mobile.firstChild);
    }
  }

  function start() {
    ensureStyle();
    mountButtons();
    apply(readPref());
    // Keep translating text the page adds later (news tabs, re-rendered lists).
    new MutationObserver(function (muts) {
      if (applying || lang !== 'ar') return;
      applying = true;
      muts.forEach(function (m) {
        if (m.type === 'characterData') translateNode(m.target);
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 3) translateNode(n);
          else if (n.nodeType === 1) { translateAttrs(n); walk(n, translateNode, translateAttrs); }
        });
      });
      applying = false;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
