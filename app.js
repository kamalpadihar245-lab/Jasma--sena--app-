const $ = s => document.querySelector(s);
let db = null, auth = null, storage = null, currentUser = null, currentAdmin = null;
const cfg = window.FIREBASE_CONFIG || {};
const configured = !!(cfg.apiKey && !cfg.apiKey.startsWith('PASTE_') && cfg.projectId && !cfg.projectId.startsWith('PASTE_'));

document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.panel').forEach(x => x.classList.toggle('active', x.id === b.dataset.tab));
}));
function msg(el, t, cls = '') { if (el) { el.textContent = ''; const p = document.createElement('p'); p.className = cls; p.textContent = t; el.appendChild(p); } }
function escapeHtml(s = '') { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function setBusy(form, busy) { const b = form.querySelector('button[type="submit"],button:not([type])'); if (b) { b.disabled = busy; b.dataset.oldText ||= b.textContent; b.textContent = busy ? 'कृपया प्रतीक्षा करें…' : b.dataset.oldText; } }
if (configured) {
  try {
    firebase.initializeApp(cfg); auth = firebase.auth(); db = firebase.firestore();
    if (firebase.storage) storage = firebase.storage();
    auth.onAuthStateChanged(async u => { currentUser = u; if (u) await loadAdmin(); else { currentAdmin = null; $('#adminArea').hidden = true; $('#loginForm').hidden = false; loadPosts(); } });
    $('#notice').textContent = 'Firebase कॉन्फ़िगरेशन मिला। ऑनलाइन सुविधाएँ उपलब्ध हैं।';
  } catch (e) { $('#notice').textContent = 'Firebase शुरू नहीं हो पाया: ' + e.message; }
}

// सदस्य फोटो का छोटा, JPEG रूप बनाएं ताकि मोबाइल से अपलोड आसान हो।
async function compressPhoto(file) {
  if (!file) return null;
  if (!file.type.startsWith('image/')) throw new Error('कृपया JPG या PNG फोटो चुनें।');
  if (file.size > 8 * 1024 * 1024) throw new Error('मूल फोटो 8 MB से छोटी चुनें।');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(resolve => c.toBlob(resolve, 'image/jpeg', .72));
    if (!blob) throw new Error('फोटो तैयार नहीं हो सकी। दूसरी फोटो चुनें।');
    if (blob.size > 4.5 * 1024 * 1024) throw new Error('फोटो 4.5 MB से बड़ी है। छोटी फोटो चुनें।');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
const photoInput = $('#photo');
if (photoInput) photoInput.addEventListener('change', () => {
  const file = photoInput.files[0]; const preview = $('#photoPreview');
  if (preview) { preview.innerHTML = ''; if (file) { const img = document.createElement('img'); img.alt = 'फोटो पूर्वावलोकन'; img.src = URL.createObjectURL(file); preview.appendChild(img); } }
});

$('#memberForm').addEventListener('submit', async e => {
  e.preventDefault(); const form = e.target; const out = $('#registerMsg');
  if (!db) { msg(out, 'अभी Firebase Config जोड़ना बाकी है। आवेदन ऑनलाइन जमा नहीं हुआ।', 'error'); return; }
  setBusy(form, true);
  try {
    const d = Object.fromEntries(new FormData(form));
    d.name = (d.name || '').trim(); d.phone = (d.phone || '').replace(/\D/g, '');
    if (!d.name || d.name.length > 80) throw new Error('कृपया सही नाम भरें।');
    if (!/^[6-9]\d{9}$/.test(d.phone)) throw new Error('सही 10 अंकों का मोबाइल नंबर भरें।');
    ['father','district','tehsil','village','position','email'].forEach(k => { d[k] = String(d[k] || '').trim().slice(0, 100); });
    const file = photoInput?.files?.[0];
    if (!file) throw new Error('आवेदन जमा करने से पहले अपनी पासपोर्ट आकार की फोटो लगाना अनिवार्य है।');
    if (!storage) throw new Error('फोटो अपलोड सेवा अभी चालू नहीं है। आवेदन जमा नहीं हुआ।');
    const blob = await compressPhoto(file);
    const path = 'application-photos/' + Date.now() + '-' + d.phone + '.jpg';
    const ref = storage.ref(path);
    await ref.put(blob, {contentType:'image/jpeg'});
    d.photoPath = path;
    if (!d.photoPath) throw new Error('फोटो अपलोड की पुष्टि नहीं हुई। आवेदन जमा नहीं हुआ।');
    delete d.photo;
    d.status = 'pending'; d.createdAt = firebase.firestore.FieldValue.serverTimestamp();
    // मोबाइल नंबर को दस्तावेज़ ID बनाने से एक नंबर का दूसरा आवेदन Firestore में नहीं बन सकेगा।
    const applicationRef = db.collection('applications').doc(d.phone);
    await db.runTransaction(async tx => {
      const existing = await tx.get(applicationRef);
      if (existing.exists) throw new Error('इस मोबाइल नंबर से आवेदन पहले ही जमा हो चुका है। एक मोबाइल नंबर से केवल एक आवेदन स्वीकार होगा।');
      tx.set(applicationRef, d);
    });
    form.reset(); if ($('#photoPreview')) $('#photoPreview').innerHTML = '';
    msg(out, 'आपका आवेदन सफलतापूर्वक जमा हो गया है। एडमिन की जाँच और मंजूरी के बाद सदस्यता सक्रिय होगी।', 'success');
  } catch (err) { msg(out, 'आवेदन जमा नहीं हुआ: ' + (err.message || 'कृपया पुनः प्रयास करें।'), 'error'); }
  finally { setBusy(form, false); }
});


// सदस्यता शुल्क: भुगतान राशि Firestore settings/membership से server पर पढ़ी जाती है।
const paymentForm = $('#paymentForm');
if (paymentForm) paymentForm.addEventListener('submit', async e => {
  e.preventDefault();
  const phone = String(new FormData(paymentForm).get('phone') || '').replace(/\D/g, '');
  const out = $('#paymentMsg');
  if (!/^[6-9]\d{9}$/.test(phone)) return msg(out, 'सही 10 अंकों का मोबाइल नंबर भरें।', 'error');
  if (!firebase.functions) return msg(out, 'पेमेंट सेवा अभी उपलब्ध नहीं है।', 'error');
  setBusy(paymentForm, true);
  try {
    const createOrder = firebase.functions().httpsCallable('createMembershipOrder');
    const result = await createOrder({phone});
    const order = result.data;
    if (!order?.orderId || !order?.keyId || !order?.amount) throw new Error('पेमेंट ऑर्डर नहीं बन पाया।');
    if (!window.Razorpay) throw new Error('पेमेंट स्क्रीन लोड नहीं हुई। इंटरनेट जाँचें।');
    const checkout = new Razorpay({
      key: order.keyId, amount: order.amount, currency: 'INR', name: 'श्री राष्ट्रीय जसमा सेना परिवार',
      description: 'एकमुश्त सदस्यता शुल्क', order_id: order.orderId,
      prefill: {contact: phone}, theme: {color:'#e87516'},
      handler: async response => {
        try {
          const verify = firebase.functions().httpsCallable('verifyMembershipPayment');
          await verify({phone, razorpay_order_id:response.razorpay_order_id,
            razorpay_payment_id:response.razorpay_payment_id, razorpay_signature:response.razorpay_signature});
          msg(out, 'भुगतान सत्यापित हो गया है। एडमिन की मंजूरी के बाद सदस्यता सक्रिय होगी।', 'success');
        } catch (err) { msg(out, 'भुगतान सत्यापन पूरा नहीं हुआ। भुगतान दोबारा न करें; एडमिन से संपर्क करें। ' + (err.message || ''), 'error'); }
      },
      modal: {ondismiss: () => msg(out, 'पेमेंट स्क्रीन बंद हुई। यदि राशि कटी हो तो दोबारा भुगतान न करें; पहले स्थिति जाँचें।', 'error')}
    });
    checkout.on('payment.failed', response => msg(out, 'भुगतान असफल: ' + (response.error?.description || 'बैंक/पेमेंट प्रदाता से जाँच करें।'), 'error'));
    checkout.open();
  } catch (err) { msg(out, 'पेमेंट शुरू नहीं हुआ: ' + (err.message || 'कृपया बाद में प्रयास करें।'), 'error'); }
  finally { setBusy(paymentForm, false); }
});

async function verifyMember(id) {
  const out = $('#verifyResult');
  if (!db) return msg(out, 'ऑनलाइन सत्यापन Firebase जोड़ने के बाद चालू होगा।', 'error');
  try {
    const snap = await db.collection('publicMembers').doc(id).get();
    if (!snap.exists || snap.data().status !== 'active') return msg(out, 'यह आईडी रिकॉर्ड में नहीं मिली या सक्रिय नहीं है।', 'error');
    const m = snap.data(); out.innerHTML = `<div class="member"><b class="success">✓ सक्रिय सदस्य</b><p>नाम: ${escapeHtml(m.name)}</p><p>आईडी: ${escapeHtml(m.memberId)}</p><p>जिला: ${escapeHtml(m.district || '—')}</p><p>पद: ${escapeHtml(m.position || 'सदस्य')}</p></div>`;
  } catch (err) { msg(out, 'जाँच नहीं हो सकी: ' + err.message, 'error'); }
}
$('#verifyForm').addEventListener('submit', async e => { e.preventDefault(); await verifyMember(new FormData(e.target).get('id').trim().toUpperCase()); });

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!auth) return msg($('#adminMsg'), 'Firebase Config जोड़ना बाकी है।', 'error');
  const form = e.target; setBusy(form, true); const d = Object.fromEntries(new FormData(form));
  try { await auth.signInWithEmailAndPassword(d.email.trim(), d.password); msg($('#adminMsg'), 'लॉगिन सफल।', 'success'); }
  catch (err) { msg($('#adminMsg'), 'लॉगिन नहीं हुआ: ' + err.message, 'error'); }
  finally { setBusy(form, false); }
});
$('#logoutBtn').addEventListener('click', () => auth && auth.signOut());

async function loadAdmin() {
  if (!currentUser || !db) return;
  const email = (currentUser.email || '').toLowerCase();
  const mainEmail = (window.MAIN_ADMIN_EMAIL || '').toLowerCase();
  const isMain = !!mainEmail && email === mainEmail;
  let role = isMain ? 'main' : '', adminData = {};
  if (!isMain) {
    try {
      const adminDoc = await db.collection('adminUsers').doc(email).get();
      if (adminDoc.exists && adminDoc.data().active === true) {
        adminData = adminDoc.data(); role = adminData.role || '';
      }
    } catch (_) { role = ''; }
  }
  if (!isMain && !['president','district'].includes(role)) {
    await auth.signOut(); msg($('#adminMsg'), 'इस ईमेल को एडमिन अनुमति नहीं है।', 'error'); return;
  }
  currentAdmin = {isMain, isPresident:role === 'president', isDistrict:role === 'district', role,
    district:String(adminData.district || '').trim()};
  if (role === 'district' && !currentAdmin.district) {
    await auth.signOut(); msg($('#adminMsg'), 'जिला एडमिन के रिकॉर्ड में जिला दर्ज नहीं है। मुख्य एडमिन से संपर्क करें।', 'error'); return;
  }
  $('#adminArea').hidden = false; $('#loginForm').hidden = true; $('#postManager').hidden = !isMain;
  const roleName = isMain ? 'मुख्य एडमिन' : role === 'president' ? 'प्रदेश अध्यक्ष एडमिन' : 'जिला एडमिन — ' + currentAdmin.district;
  $('#adminIdentity').textContent = roleName + ' : ' + currentUser.email;
  await refreshLists(); await loadPosts();
}
async function refreshLists() {
  try {
    let pendingQuery = db.collection('applications').where('status', '==', 'pending');
    let activeQuery = db.collection('members').where('status', '==', 'active');
    if (currentAdmin?.isDistrict) {
      pendingQuery = pendingQuery.where('district', '==', currentAdmin.district);
      activeQuery = activeQuery.where('district', '==', currentAdmin.district);
    }
    const [p, a] = await Promise.all([pendingQuery.get(), activeQuery.get()]);
    $('#stats').innerHTML = `<div>लंबित आवेदन: <b>${p.size}</b></div><div>सक्रिय सदस्य: <b>${a.size}</b></div>`;
    $('#pendingList').innerHTML = ''; if (p.empty) $('#pendingList').textContent = 'कोई लंबित आवेदन नहीं।';
    p.forEach(doc => {
      const m = doc.data(), div = document.createElement('div'); div.className = 'member';
      const title = document.createElement('b'); title.textContent = m.name || 'नाम उपलब्ध नहीं'; div.appendChild(title);
      if (m.photoPath && storage) { const photo=document.createElement('img'); photo.alt='आवेदक फोटो'; photo.className='admin-photo'; storage.ref(m.photoPath).getDownloadURL().then(u=>photo.src=u).catch(()=>{}); div.appendChild(photo); }
      [['मोबाइल',m.phone],['जिला',m.district],['तहसील',m.tehsil],['ग्राम',m.village],['पद',m.position]].forEach(([k,v]) => { if(v) { const p=document.createElement('p'); p.textContent=k+': '+v; div.appendChild(p); } });
      if (currentAdmin?.isMain || (currentAdmin?.isDistrict && m.district === currentAdmin.district)) {
        const btn=document.createElement('button'); btn.className='primary'; btn.textContent='मंजूर करें और आईडी बनाएँ'; btn.addEventListener('click',()=>approve(doc.id,m)); div.appendChild(btn);
      }
      $('#pendingList').appendChild(div);
    });
    $('#activeList').innerHTML = ''; if (a.empty) $('#activeList').textContent = 'अभी सक्रिय सदस्य नहीं।';
    a.forEach(doc => {
      const m=doc.data(), div=document.createElement('div'); div.className='member';
      const b=document.createElement('b'); b.textContent=m.name || 'सदस्य'; div.appendChild(b);
      const p=document.createElement('p'); p.textContent='आईडी: '+(m.memberId||'—'); div.appendChild(p);
      const d=document.createElement('p'); d.textContent='जिला: '+(m.district||'—'); div.appendChild(d);
      const qr=document.createElement('div'); qr.className='qr'; div.appendChild(qr);
      const url=location.origin+location.pathname+'?verify='+encodeURIComponent(m.memberId||'');
      if(window.QRCode && m.memberId) new QRCode(qr,{text:url,width:112,height:112});
      const print=document.createElement('button'); print.className='secondary'; print.textContent='आईडी प्रिंट करें'; print.addEventListener('click',()=>printMember(m)); div.appendChild(print);
      $('#activeList').appendChild(div);
    });
  } catch (err) { msg($('#adminMsg'), 'सूची लोड नहीं हुई: '+err.message, 'error'); }
}
async function approve(id, m) {
  const permitted = currentAdmin?.isMain || (currentAdmin?.isDistrict && m.district === currentAdmin.district);
  if (!permitted) return alert('आपको इस आवेदन को मंजूर करने की अनुमति नहीं है।');
  if (!confirm((m.name || 'इस आवेदन') + ' को मंजूर करके सदस्य आईडी बनानी है?')) return;
  const memberId='JASMA-'+Date.now().toString().slice(-8);
  try {
    const record={name:m.name||'',father:m.father||'',phone:m.phone||'',district:m.district||'',tehsil:m.tehsil||'',village:m.village||'',position:m.position||'सदस्य',photoPath:m.photoPath||'',memberId,status:'active',approvedBy:currentUser.email,approvedAt:firebase.firestore.FieldValue.serverTimestamp()};
    const batch=db.batch();
    batch.set(db.collection('members').doc(memberId),record);
    batch.set(db.collection('publicMembers').doc(memberId),{name:record.name,district:record.district,position:record.position,memberId,status:'active'});
    batch.update(db.collection('applications').doc(id),{status:'approved',memberId,approvedBy:currentUser.email,approvedAt:firebase.firestore.FieldValue.serverTimestamp()});
    await batch.commit(); await refreshLists(); alert('सदस्य मंजूर हुआ। आईडी: '+memberId);
  } catch(e) { alert('कार्रवाई असफल: '+e.message); }
}
async function printMember(m) {
  let photoHtml=''; if(m.photoPath && storage) { try { const u=await storage.ref(m.photoPath).getDownloadURL(); photoHtml=`<img src="${u}" style="width:92px;height:112px;object-fit:cover;border:1px solid #ddd;border-radius:8px">`; } catch(e) {} }
  const w=window.open('','_blank','width=520,height=650'); if(!w) return alert('आईडी प्रिंट करने के लिए ब्राउज़र में पॉप-अप अनुमति दें।');
  w.document.write(`<!doctype html><html lang="hi"><meta charset="utf-8"><title>डिजिटल सदस्य आईडी</title><style>body{font-family:Arial,sans-serif;padding:24px}.card{border:3px solid #e87516;border-radius:16px;padding:22px;max-width:390px;margin:auto;text-align:center}h2{color:#a84a00}p{margin:10px}</style><div class="card"><h2>श्री राष्ट्रीय जसमा सेना परिवार</h2><b>मध्य प्रदेश</b><hr><h3>सदस्य पहचान पत्र</h3>${photoHtml}<p>नाम: ${escapeHtml(m.name)}</p><p>आईडी: ${escapeHtml(m.memberId)}</p><p>जिला: ${escapeHtml(m.district||'—')}</p><p>पद: ${escapeHtml(m.position||'सदस्य')}</p><p>वैधता: पद पर रहने तक</p><p><b>जय मां जसमा</b></p></div><script>window.onload=()=>window.print()<\/script></html>`); w.document.close();
}
window.addEventListener('load', () => { loadPosts(); const v=new URLSearchParams(location.search).get('verify'); if(v) { document.querySelector('[data-tab="verify"]').click(); $('#verifyForm input[name="id"]').value=v; verifyMember(v); } });


// सार्वजनिक संगठन सूचनाएँ; प्रकाशित सामग्री केवल मुख्य एडमिन जोड़/हटा सकता है।
async function loadPosts() {
  const target = $('#publicPosts');
  if (!target) return;
  if (!db) { target.textContent = 'ऑनलाइन सूचनाएँ देखने के लिए Firebase कॉन्फ़िगरेशन आवश्यक है।'; return; }
  try {
    const snap = await db.collection('posts').orderBy('createdAt', 'desc').limit(50).get();
    target.innerHTML = '';
    if (snap.empty) { target.textContent = 'अभी कोई सूचना प्रकाशित नहीं हुई है।'; return; }
    snap.forEach(doc => {
      const post = doc.data(), card = document.createElement('article');
      card.className = 'post-card';
      const labels = {notice:'संगठन सूचना',event:'कार्यक्रम / बैठक',photo:'फोटो गैलरी',video:'वीडियो गैलरी'};
      const tag = document.createElement('span'); tag.className = 'post-tag'; tag.textContent = labels[post.category] || 'संगठन सूचना'; card.appendChild(tag);
      const heading = document.createElement('h3'); heading.textContent = post.title || 'संगठन सूचना'; card.appendChild(heading);
      if (post.body) { const body = document.createElement('p'); body.textContent = post.body; card.appendChild(body); }
      if (post.category === 'event') {
        const details = document.createElement('div'); details.className = 'event-details';
        if (post.eventDate) { const d = document.createElement('p'); d.textContent = 'तारीख: ' + post.eventDate; details.appendChild(d); }
        if (post.eventTime) { const t = document.createElement('p'); t.textContent = 'समय: ' + post.eventTime; details.appendChild(t); }
        if (post.location) { const l = document.createElement('p'); l.textContent = 'स्थान: ' + post.location; details.appendChild(l); }
        if (details.childNodes.length) card.appendChild(details);
      }
      if (post.mediaPath && storage) {
        storage.ref(post.mediaPath).getDownloadURL().then(url => {
          let media;
          if (post.mediaType === 'video') { media = document.createElement('video'); media.controls = true; media.playsInline = true; }
          else { media = document.createElement('img'); media.alt = post.title || 'संगठन फोटो'; }
          media.className = 'post-media'; media.src = url; card.appendChild(media);
        }).catch(() => {});
      }
      const date = document.createElement('div'); date.className = 'post-date';
      date.textContent = post.createdAt?.toDate ? post.createdAt.toDate().toLocaleString('hi-IN') : 'हाल में प्रकाशित';
      card.appendChild(date);
      target.appendChild(card);
    });
  } catch (err) { target.textContent = 'सूचनाएँ लोड नहीं हुईं: ' + err.message; }
}

const postForm = $('#postForm');
const postCategory = postForm?.elements?.category;
const postMediaInput = $('#postMedia');
function syncPostMediaRequirement() {
  if (!postCategory || !postMediaInput) return;
  const category = postCategory.value;
  postMediaInput.required = category === 'photo' || category === 'video';
  postMediaInput.accept = category === 'photo' ? 'image/*' : category === 'video' ? 'video/*' : 'image/*,video/*';
}
if (postCategory) { postCategory.addEventListener('change', syncPostMediaRequirement); syncPostMediaRequirement(); }
if (postForm) postForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (!currentAdmin?.isMain || !db) return msg($('#postMsg'), 'केवल मुख्य एडमिन सूचना प्रकाशित कर सकता है।', 'error');
  setBusy(postForm, true);
  try {
    const data = Object.fromEntries(new FormData(postForm));
    const title = String(data.title || '').trim(), body = String(data.body || '').trim();
    const category = String(data.category || 'notice');
    const eventDate = String(data.eventDate || ''), eventTime = String(data.eventTime || ''), locationText = String(data.location || '').trim();
    if (!title || title.length > 100 || body.length > 2000) throw new Error('शीर्षक या संदेश की लंबाई सही रखें।');
    if (category === 'event' && (!eventDate || !eventTime || !locationText)) throw new Error('कार्यक्रम के लिए तारीख, समय और स्थान भरना जरूरी है।');
    const file = $('#postMedia')?.files?.[0];
    let mediaPath = '', mediaType = '';
    if ((category === 'photo' || category === 'video') && !file) {
      throw new Error(category === 'photo' ? 'फोटो गैलरी प्रकाशित करने के लिए फोटो चुनना अनिवार्य है।' : 'वीडियो गैलरी प्रकाशित करने के लिए वीडियो चुनना अनिवार्य है।');
    }
    if (file) {
      if (!storage) throw new Error('Firebase Storage चालू नहीं है।');
      const isImage = file.type.startsWith('image/'), isVideo = file.type.startsWith('video/');
      if (!isImage && !isVideo) throw new Error('केवल फोटो या वीडियो अपलोड करें।');
      const max = isVideo ? 50 * 1024 * 1024 : 5 * 1024 * 1024;
      if (file.size > max) throw new Error(isVideo ? 'वीडियो 50 MB से छोटा होना चाहिए।' : 'फोटो 5 MB से छोटी होनी चाहिए।');
      mediaType = isVideo ? 'video' : 'image';
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
      mediaPath = 'content-media/' + Date.now() + '-' + safeName;
      await storage.ref(mediaPath).put(file, {contentType:file.type});
    }
    if (category === 'photo' && file && !mediaType.startsWith('image')) throw new Error('फोटो गैलरी के लिए फोटो चुनें।');
    if (category === 'video' && file && mediaType !== 'video') throw new Error('वीडियो गैलरी के लिए वीडियो चुनें।');
    await db.collection('posts').add({
      category, title, body, eventDate: category === 'event' ? eventDate : '',
      eventTime: category === 'event' ? eventTime : '', location: category === 'event' ? locationText : '',
      mediaPath, mediaType,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdBy: currentUser.email
    });
    postForm.reset(); msg($('#postMsg'), 'सूचना सफलतापूर्वक प्रकाशित हुई।', 'success');
    await loadPosts();
  } catch (err) { msg($('#postMsg'), 'प्रकाशित नहीं हुआ: ' + err.message, 'error'); }
  finally { setBusy(postForm, false); }
});


async function loadFeeSettings() {
  const form = $('#feeSettingsForm'); if (!form || !db) return;
  try {
    const snap = await db.collection('settings').doc('membership').get();
    form.elements.amountRupees.value = snap.exists ? (snap.data().amountRupees || '') : '';
  } catch (e) { msg($('#feeSettingsMsg'), 'शुल्क सेटिंग नहीं पढ़ी जा सकी: ' + e.message, 'error'); }
}
const feeSettingsForm = $('#feeSettingsForm');
if (feeSettingsForm) feeSettingsForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (!currentAdmin?.isMain) return msg($('#feeSettingsMsg'), 'केवल मुख्य एडमिन शुल्क बदल सकता है।', 'error');
  const amountRupees = Number(feeSettingsForm.elements.amountRupees.value);
  if (!Number.isInteger(amountRupees) || amountRupees < 1 || amountRupees > 100000) return msg($('#feeSettingsMsg'), 'शुल्क ₹1 से ₹1,00,000 के बीच पूर्ण रुपये में भरें।', 'error');
  try {
    await db.collection('settings').doc('membership').set({amountRupees, updatedAt:firebase.firestore.FieldValue.serverTimestamp(), updatedBy:currentUser.email});
    msg($('#feeSettingsMsg'), 'एकमुश्त सदस्यता शुल्क सेव हो गया: ₹' + amountRupees, 'success');
  } catch (err) { msg($('#feeSettingsMsg'), 'शुल्क सेव नहीं हुआ: ' + err.message, 'error'); }
});
