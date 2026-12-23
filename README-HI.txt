श्री राष्ट्रीय जसमा सेना परिवार मध्य प्रदेश — एकीकृत ऐप पैकेज
============================================================
Firebase Project ID: jasma-sena-125
मुख्य एडमिन ईमेल: Kamalpadihar245@gmail.com

इस एक ZIP में ऐप की वेबसाइट, सदस्यता, एडमिन, सूचना/कार्यक्रम/मीडिया, भुगतान इंटीग्रेशन और बैकअप के लिए आवश्यक फाइलें एक साथ रखी गई हैं। अलग-अलग अपडेट ZIP जोड़ने की जरूरत नहीं होनी चाहिए; इस पैकेज को एक ही प्रोजेक्ट के रूप में deploy करें।

ऐप में शामिल सुविधाएँ
--------------------
1. मोबाइल-फ्रेंडली सदस्य आवेदन; फोटो अनिवार्य है और फोटो अपलोड सफल होने के बाद ही आवेदन जमा होगा।
2. एक मोबाइल नंबर से एक आवेदन।
3. मुख्य एडमिन लॉगिन और सदस्य मंजूरी।
4. प्रदेश अध्यक्ष एडमिन: सभी जिलों के आवेदन/सदस्य देख सकता है; मंजूरी नहीं।
5. जिला एडमिन: केवल अपने जिले के आवेदन/सदस्य देख सकता है और अपने जिले के आवेदन मंजूर कर सकता है।
6. सदस्य मंजूरी पर डिजिटल सदस्य आईडी, QR सत्यापन और आईडी प्रिंट।
7. सार्वजनिक संगठन सूचना, कार्यक्रम/बैठक (तारीख, समय, स्थान), फोटो और वीडियो गैलरी।
8. मुख्य एडमिन के लिए एकमुश्त सदस्यता शुल्क सेटिंग।
9. Razorpay के माध्यम से सुरक्षित ऑनलाइन भुगतान का server-side integration।
10. रोजाना 02:00 बजे (Asia/Kolkata) Firestore export backup के लिए scheduled function।
11. Firestore और Storage नियम: आवेदन, सदस्य, पोस्ट और अपलोड मीडिया को ऐप से delete करने की अनुमति नहीं।

महत्वपूर्ण — ZIP बनना और वेबसाइट पर live होना अलग बातें हैं
----------------------------------------------------------
यह पैकेज तैयार है, लेकिन इसे Firebase पर deploy किए बिना आपकी live वेबसाइट में नए विभाग नहीं दिखेंगे। इस चैट से आपके Firebase खाते में कोई deploy नहीं किया गया है। मौजूदा live ऐप/डेटा को न हटाएँ। पहले backup लें और फिर इस पैकेज को उसी Firebase project में deploy करें।

ऑनलाइन भुगतान चालू करने के लिए
-----------------------------
- संगठन का Razorpay Merchant Account/KYC आवश्यक है।
- पहले Test API keys लें। Firebase CLI में:
    firebase functions:secrets:set RAZORPAY_KEY_ID
    firebase functions:secrets:set RAZORPAY_KEY_SECRET
- Secret को app.js या firebase-config.js में कभी न लिखें।
- मुख्य एडमिन लॉगिन से ऐप में सदस्यता शुल्क सेट करें।
- Test mode में भुगतान जाँचें; सफल परीक्षण के बाद ही Live keys लगाएँ।
- बिना Merchant account/keys के payment button से वास्तविक भुगतान नहीं होगा।

रोजाना ऑटो बैकअप चालू करने के लिए
---------------------------------
- Firebase/Google Cloud project को Blaze (pay-as-you-go) plan पर होना पड़ सकता है; Cloud Scheduler, Functions और Storage पर शुल्क लग सकता है।
- Google Cloud Storage में उसी project का bucket बनाएँ।
- deploy के दौरान BACKUP_BUCKET parameter में bucket का नाम (gs:// के बिना) दें।
- Functions runtime service account को Firestore export और उस bucket में लिखने की IAM अनुमति दें।
- Cloud Logging और bucket के firestore-auto/ path में export की जाँच करें।
- Billing alerts और bucket retention policy सेट करें।
- Backup function रोज 02:00 बजे Asia/Kolkata पर चलता है, लेकिन ऊपर की cloud permissions/सेटअप पूरे होने के बाद ही।

जिला एडमिन बनाने के लिए
----------------------
1. Firebase Authentication > Users में जिला अध्यक्ष का ईमेल user बनाएँ और पासवर्ड सुरक्षित तरीके से सेट करें।
2. Firestore Database > adminUsers में document बनाएँ। Document ID ईमेल का lowercase रूप हो।
3. Fields:
   email: districtadmin@example.com (string; वही lowercase ईमेल)
   role: district (string)
   active: true (boolean)
   name: जिला अध्यक्ष का नाम (string)
   district: आवेदन फॉर्म में प्रयुक्त जिले का नाम बिल्कुल उसी spelling में (string)
4. जिला एडमिन उसी ईमेल/पासवर्ड से ऐप के एडमिन टैब में लॉगिन करेगा।

प्रदेश अध्यक्ष एडमिन बनाने के लिए
-------------------------------
1. Firebase Authentication में अध्यक्ष का ईमेल user बनाएँ।
2. adminUsers में lowercase ईमेल document ID के साथ fields रखें:
   email: president@example.com
   role: president
   active: true
   name: प्रदेश अध्यक्ष का नाम
3. प्रदेश अध्यक्ष सभी आवेदन/सदस्य देख सकेगा, पर मंजूरी नहीं कर सकेगा।

एक बार में deploy करने के लिए (कंप्यूटर या Firebase CLI समर्थित वातावरण)
------------------------------------------------------------------------
1. ZIP extract करके सभी फाइलें एक ही project folder में रखें।
2. उसी Firebase project में login/select करें:
    npm install -g firebase-tools
    firebase login
    firebase use jasma-sena-125
3. Functions dependencies install करें:
    cd functions
    npm install
    cd ..
4. पहले मौजूदा Firestore डेटा का export/backup लें।
5. Razorpay secrets और BACKUP_BUCKET सेट करें (यदि भुगतान/backup अभी configure करना है)।
6. deploy:
    firebase deploy
7. Firestore indexes तैयार होने दें और logs जाँचें।

ध्यान: मोबाइल Firebase Console में ZIP upload करके Cloud Functions deploy नहीं कर सकता। Firebase CLI समर्थित कंप्यूटर/वर्कफ़्लो की जरूरत होगी। अगर आप केवल मोबाइल इस्तेमाल कर रहे हैं तो GitHub/Cloud Build जैसे deploy workflow को अलग से सेट करना होगा; इस ZIP को Hosting में सीधे file-by-file upload न करें।

डेटा सुरक्षा
------------
- नए Firestore/Storage rules ऐप से delete रोकते हैं।
- यह पुराने डेटा का backup अपने आप नहीं बनाता, जब तक scheduled backup की cloud setup पूरी और deploy न हो।
- कोई भी cloud system 100% जोखिम-मुक्त नहीं है: project deletion, billing बंद होना, account access खोना या गलत deploy का जोखिम रहता है। नियमित backup और सुरक्षित account recovery जरूरी हैं।
- पुरानी live site को तब तक न बदलें जब तक export backup और test deployment की पुष्टि न हो।

अन्य संगठन कार्य
---------------
सूचना/कार्यक्रम/फोटो/वीडियो पोस्ट के रूप में प्रकाशित किए जा सकते हैं। कन्यादान, रक्तदान, सहायता, वाहन/पदाधिकारी रजिस्टर, दान-लेखा जैसे अलग-अलग समर्पित मॉड्यूल इस संस्करण में अलग database workflows के रूप में शामिल नहीं हैं; उन्हें अगले चरण में जोड़ा जा सकता है।
