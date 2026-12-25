// Every stop on the tour. Edit the text here; no 3D code needed.
//
// pos   where the visitor stands [x, z] in metres (x = east, z = south)
// look  the point they face
// path  walking points from the previous stop (null = jump there)
// zone  [x1, z1, x2, z2]: walking into it shows the card
// tag   how far the information can be trusted:
//       web    facility listed by the school (website, e-brochure, disclosure)
//       sat    position read from the satellite map
//       sample room drawn in code after the school's video; location not confirmed
//       video  seen in the school's video; location not confirmed
//       guess  location not confirmed
//
// pitch  camera tilt on arrival (up is positive), so the card does not hide the sight
// video  second in the school's own tour video (VIDEO below) that shows the place
// link   school web page with photos, where the video does not show the place
// photo  a picture from the school's own footage, kept in photos/

export const TAGS = {
  web: '✓ स्कूल की सार्वजनिक जानकारी · Listed by the school',
  sat: '◎ जगह नक्शे से · Position from satellite view',
  sample: '✎ नमूना कमरा, असली जगह तय नहीं · Sample room, actual location not confirmed yet',
  video: '▶ स्कूल के वीडियो में दिखा · In the school’s video, location a guess',
  guess: '? जगह अनुमानित · Location is a guess',
};

export const VIDEO = 'https://www.youtube.com/watch?v=N0kLgf3xGmY';
const SITE = 'https://www.dpsvaranasi.com/facilities/';

export const PLACES = [
  {
    id: 'gate', pitch: 0.2, video: 0, photo: 'photos/aerial.webp', hi: 'मुख्य द्वार', en: 'Main gate', pos: [0, 74], look: [0, 40], path: null,
    zone: [-14, 57, 14, 75], tag: 'sat',
    textHi: 'वाराणसी–प्रयागराज मार्ग (NH-19) पर, अमरा चौराहे के पास।',
    textEn: 'On the Varanasi–Prayagraj road (NH-19), near Amra Chauraha.',
  },
  {
    id: 'entrance', pitch: 0.26, video: 1050, photo: 'photos/front.webp', hi: 'मुख्य भवन का प्रवेश', en: 'Main entrance', pos: [1, 31], look: [0, 0], path: [[0, 52]],
    zone: [-7, 1, 14, 40], tag: 'sat',
    textHi: 'प्रवेश द्वार से होकर अंदर आँगन तक पहुँचते हैं। विकिपीडिया के अनुसार पहला सत्र अप्रैल 2003 में शुरू हुआ।',
    textEn: 'Walk through the porch to the courtyard. Wikipedia says the first session began in April 2003.',
  },
  {
    id: 'reception', video: 110, hi: 'रिसेप्शन', en: 'Reception', pos: [-7.5, -5], look: [-15, -5], path: [[-6, 21], [-2, 6], [0, -5]],
    zone: [-18, -10, -5, 0], tag: 'sample',
    textHi: 'प्रवेश और अन्य जानकारी के लिए अभिभावक यहाँ से शुरू करें। वेबसाइट: dpsvaranasi.com',
    textEn: 'Parents start here for admissions and other queries. Website: dpsvaranasi.com',
  },
  {
    id: 'wall', pitch: 0, video: 292, hi: 'ट्रॉफी और लक्ष्य दीवार', en: 'Trophies and goals wall', pos: [-7.9, -24], look: [-7.9, -10], path: [[0, -5], [0, -13]],
    zone: [-13, -26, -4, -11], tag: 'video',
    textHi: 'ट्रॉफियों की अलमारी और संयुक्त राष्ट्र के सतत विकास लक्ष्यों वाली रंगीन दीवार।',
    textEn: 'A trophy cabinet and a painted wall of the UN Sustainable Development Goals.',
  },
  {
    id: 'courtyard', pitch: 0.14, video: 835, hi: 'आँगन और विंग', en: 'Courtyard and wings', pos: [2, -16], look: [8, -36], path: [[0, -16]],
    zone: [-14, -46, 22, -10], tag: 'web',
    textHi: 'आनंदम (प्री-प्राइमरी से कक्षा 2), जिज्ञासा (3–5), चेतना (6–8), समर्पण (9–12)।',
    textEn: 'Aanandam (pre-primary to Grade 2), Jigyasa (3–5), Chetna (6–8), Samarpan (9–12).',
  },
  {
    id: 'classroom', video: 62, hi: 'स्मार्ट कक्षा', en: 'Smart classroom', pos: [-16, -17], look: [-28, -17], path: [[-10, -17]],
    zone: [-28, -24, -14, -10], tag: 'sample',
    textHi: 'स्कूल के अनुसार 62 कक्षा-कक्ष हैं, तकनीक से सुसज्जित।',
    textEn: 'The school reports 62 classrooms, with technology-enabled teaching.',
  },
  {
    id: 'library', video: 270, hi: 'पुस्तकालय', en: 'Library', pos: [-16, -34], look: [-28, -36], path: [[-11, -17], [-11, -34]],
    zone: [-28, -46, -14, -24], tag: 'sample',
    textHi: 'सीनियर और जूनियर पुस्तकालय, तथा ई-लाइब्रेरी।',
    textEn: 'Senior and junior libraries, plus an e-library.',
  },
  {
    id: 'science', video: 982, hi: 'विज्ञान प्रयोगशाला', en: 'Science lab', pos: [24, -19], look: [36, -19], path: [[-11, -34], [-9, -21], [19, -19]],
    zone: [22, -28, 36, -10], tag: 'sample',
    textHi: 'भौतिकी, रसायन, जीवविज्ञान और गणित की प्रयोगशालाएँ।',
    textEn: 'Physics, chemistry, biology and mathematics labs.',
  },
  {
    id: 'computer', video: 1009, hi: 'कंप्यूटर लैब', en: 'Computer lab', pos: [24, -37], look: [36, -37], path: [[19, -19], [19, -37]],
    zone: [22, -46, 36, -28], tag: 'sample',
    textHi: 'स्कूल की वेबसाइट के अनुसार, रोज़ की डिजिटल पढ़ाई में क्रोमबुक का उपयोग होता है।',
    textEn: 'According to the school website, Chromebooks are used in everyday digital learning.',
  },
  {
    id: 'arts', video: 946, hi: 'संगीत, नृत्य और कला कक्ष', en: 'Music, dance and art', pos: [23, -4.5], look: [31, -4.5], path: [[19, -37], [20, -12], [20, -7]],
    zone: [18, -10, 32, 0], tag: 'sample',
    textHi: 'नृत्य, संगीत, नाटक और चित्रकला के लिए विशेष कक्ष।',
    textEn: 'Special rooms for dance, music, drama and visual art.',
  },
  {
    id: 'auditorium', pitch: 0.06, video: 622, hi: 'सभागार', en: 'Auditorium', pos: [-5, -70], look: [-28, -70], path: [[20, -7], [20, -12], [10, -44], [9, -52], [3, -68]],
    zone: [-28, -92, -2, -56], tag: 'sample',
    textHi: 'नाटक, वार्षिक समारोह और शैक्षणिक गोष्ठियों के लिए बहु-उद्देशीय सभागार।',
    textEn: 'Multi-purpose auditorium for theatre, annual functions and seminars.',
  },
  {
    id: 'amphi', video: 513, hi: 'मुक्ताकाश मंच', en: 'Amphitheatre', pos: [14, -74], look: [14, -92], path: [[1, -70], [8, -72]],
    zone: [3, -95, 26, -72], tag: 'guess',
    textHi: 'खुले आसमान के नीचे पढ़ाई और कार्यक्रमों के लिए।',
    textEn: 'Open-air space for outdoor learning and performances.',
  },
  {
    id: 'tinkering', pitch: 0.14, link: SITE + 'academic_facilities', linkText: '↗ स्कूल की वेबसाइट पर पढ़ें · Read on the school’s website', hi: 'टिंकरिंग लैब', en: 'Tinkering lab', pos: [-6, -102], look: [-14, -102], path: [[3, -74], [3, -101], [-1, -102]],
    zone: [-15, -112, -2, -92], tag: 'sample',
    textHi: 'औज़ारों और तकनीक के साथ खुद करके सीखने की जगह।',
    textEn: 'Hands-on work with tools and technology, as the school’s website describes it.',
  },
  {
    id: 'stemlang', pitch: 0.14, link: SITE + 'academic_facilities', linkText: '↗ स्कूल की वेबसाइट पर पढ़ें · Read on the school’s website', hi: 'STEM और भाषा लैब', en: 'STEM and language labs', pos: [33, -102], look: [42, -102], path: [[-1, -102], [3, -101], [27, -102], [31, -102]],
    zone: [30, -112, 43, -92], tag: 'sample',
    textHi: 'स्कूल की वेबसाइट पर STEM और भाषा प्रयोगशालाएँ बताई गई हैं।',
    textEn: 'STEM and language labs are listed on the school’s website.',
  },
  {
    id: 'cafeteria', video: 1020, hi: 'कैफ़ेटेरिया', en: 'Cafeteria', pos: [32, -68], look: [48, -68], path: [[31, -102], [27, -102], [27, -70]],
    zone: [30, -80, 50, -56], tag: 'sample',
    textHi: 'संतुलित भोजन; गैस वाले पेय नहीं। भुगतान मासिक कूपन से।',
    textEn: 'Balanced meals and no aerated drinks; paid with monthly coupons.',
  },
  {
    id: 'indoor', video: 492, hi: 'इंडोर खेल परिसर', en: 'Indoor sports hall', pos: [79, -61], look: [79, -84], path: [[27, -68], [27, -51], [56, -51], [79, -53]],
    zone: [66, -86, 92, -58], tag: 'sample',
    textHi: 'शतरंज, बैडमिंटन और टेबल टेनिस, प्रशिक्षकों के साथ।',
    textEn: 'Chess, badminton and table tennis with instructors.',
  },
  {
    id: 'ground', video: 430, hi: 'खेल का मैदान', en: 'Playground', pos: [68, -22], look: [100, -4], path: [[79, -53], [68, -45]],
    zone: [54, -50, 126, 56], tag: 'sat',
    textHi: 'क्रिकेट और फ़ुटबॉल के लिए खुला मैदान; स्कूल स्केटिंग, कराटे, योग और एरोबिक्स भी सिखाता है। फ़ुटसल मैदान की जगह अनुमानित है।',
    textEn: 'Open field for cricket and football; the school also offers skating, karate, yoga and aerobics. The futsal ground’s spot is a guess.',
  },
  {
    id: 'pool', video: 532, hi: 'तरणताल', en: 'Swimming pool', pos: [95, -97], look: [95, -120], path: [[68, -45], [98, -52], [98, -94]],
    zone: [78, -134, 112, -92], tag: 'guess',
    textHi: 'सफ़ेद छत के नीचे स्विमिंग पूल; परिसर में उसकी सही जगह की पुष्टि बाकी है।',
    textEn: 'A pool under a white canopy; its exact spot on campus needs confirming.',
  },
  {
    id: 'courts', link: SITE + 'sports-recreation', hi: 'बास्केटबॉल कोर्ट', en: 'Basketball courts', pos: [60, -109], look: [55, -130], path: [[75, -98], [62, -104]],
    zone: [38, -140, 72, -108], tag: 'sat',
    textHi: 'परिसर के उत्तरी भाग में कोर्ट।',
    textEn: 'Courts at the north side of the campus.',
  },
  {
    id: 'play', video: 890, hi: 'बच्चों का खेल क्षेत्र', en: 'Children’s play area', pos: [-23, 18], look: [-31, 7], path: null,
    zone: [-38, 2, -18, 19], tag: 'guess',
    textHi: 'कृत्रिम घास पर सुरंग, स्लाइड और झूले, स्कूल की तस्वीर के अनुसार। परिसर में इसकी जगह अनुमानित है।',
    textEn: 'Tunnels, slides and swings on artificial turf, after the school’s photo. Its spot on campus is a guess.',
  },
  {
    id: 'buses', video: 1033, hi: 'बस पार्किंग', en: 'School buses', pos: [-10, 36], look: [-30, 36], path: null,
    zone: [-44, 20, -8, 55], tag: 'sat',
    textHi: 'स्कूल के ई-ब्रोशर के अनुसार बसों में GPS और CCTV हैं।',
    textEn: 'The school e-brochure says buses have GPS tracking and CCTV.',
  },
];
