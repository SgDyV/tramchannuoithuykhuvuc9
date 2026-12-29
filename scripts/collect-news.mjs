// Bộ thu thập tin tức — chạy bởi GitHub Actions (máy chủ, không bị rào CORS).
// Gom tin + ẢNH THẬT của từng bài, ghi ra news.json để trang web đọc trực tiếp.
import { writeFileSync, readFileSync } from 'node:fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Truy vấn Google Tin tức (tổng hợp bài từ RẤT NHIỀU báo VN theo chủ đề — không bị chặn).
const gn = q => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=vi&gl=VN&ceid=VN:vi';

// Báo Nông nghiệp & Môi trường — RSS theo chuyên mục, MỖI BÀI CÓ ẢNH THẬT + link trực tiếp.
const nnmt = s => ({ key:'nnmt', label:'Báo Nông nghiệp & Môi trường', icon:'🌾', type:'rss',
  base:'https://nongnghiepmoitruong.vn', max:10, url:'https://nongnghiepmoitruong.vn/' + s + '.rss' });

const SOURCES = [
  // Nguồn chính: Chi cục CNTY TP.HCM (có RSS + ảnh bài)
  { key:'chicuccntyhcm', label:'Chi cục CNTY HCM', icon:'🏥', type:'rss',
    base:'https://chicuccntyhcm.gov.vn', url:'https://chicuccntyhcm.gov.vn/syndication.axd' },
  // Báo NN&MT: nhiều chuyên mục — TẤT CẢ đều có ẢNH BÀI THẬT (lọc chủ đề ở phía web)
  nnmt('thu-y'), nnmt('chan-nuoi'), nnmt('dich-benh'), nnmt('thi-truong'), nnmt('thuy-san'),
  nnmt('thoi-su'), nnmt('nong-thon-moi'), nnmt('moi-truong'), nnmt('khoa-hoc-cong-nghe'), nnmt('trong-trot'),
  // Báo lớn (nhiều nguồn khác) — quét chuyên mục kinh tế/đời sống/sức khỏe, LỌC CHỦ ĐỀ chăn nuôi–thú y, đều có ẢNH THẬT
  { key:'vnexpress', label:'VnExpress', icon:'📰', type:'rss', max:60,
    base:'https://vnexpress.net', url:'https://vnexpress.net/rss/kinh-doanh.rss' },
  { key:'vnexpress', label:'VnExpress', icon:'📰', type:'rss', max:60,
    base:'https://vnexpress.net', url:'https://vnexpress.net/rss/khoa-hoc-cong-nghe.rss' },
  { key:'thanhnien', label:'Báo Thanh Niên', icon:'📰', type:'rss', max:50,
    base:'https://thanhnien.vn', url:'https://thanhnien.vn/rss/kinh-te.rss' },
  { key:'dantri', label:'Báo Dân Trí', icon:'📰', type:'rss', max:100,
    base:'https://dantri.com.vn', url:'https://dantri.com.vn/rss/kinh-doanh.rss' },
  { key:'dantri', label:'Báo Dân Trí', icon:'📰', type:'rss', max:100,
    base:'https://dantri.com.vn', url:'https://dantri.com.vn/rss/suc-khoe.rss' },
  { key:'vietnamplus', label:'VietnamPlus (TTXVN)', icon:'📰', type:'rss', max:50,
    base:'https://www.vietnamplus.vn', url:'https://www.vietnamplus.vn/rss/kinhte.rss' },
  { key:'tienphong', label:'Báo Tiền Phong', icon:'📰', type:'rss', max:50,
    base:'https://tienphong.vn', url:'https://tienphong.vn/rss/kinh-te-3.rss' },
  { key:'znews', label:'ZNews', icon:'📰', type:'rss', max:50,
    base:'https://znews.vn', url:'https://znews.vn/rss/kinh-doanh-tai-chinh.rss' },
  // Thêm chuyên mục sức khỏe (tin ATTP/dịch bệnh) + thời sự — bắt thêm tin chăn nuôi–thú y có ảnh
  { key:'vnexpress', label:'VnExpress', icon:'📰', type:'rss', max:60,
    base:'https://vnexpress.net', url:'https://vnexpress.net/rss/suc-khoe.rss' },
  { key:'vnexpress', label:'VnExpress', icon:'📰', type:'rss', max:60,
    base:'https://vnexpress.net', url:'https://vnexpress.net/rss/thoi-su.rss' },
  { key:'thanhnien', label:'Báo Thanh Niên', icon:'📰', type:'rss', max:50,
    base:'https://thanhnien.vn', url:'https://thanhnien.vn/rss/suc-khoe.rss' },
  { key:'dantri', label:'Báo Dân Trí', icon:'📰', type:'rss', max:100,
    base:'https://dantri.com.vn', url:'https://dantri.com.vn/rss/xa-hoi.rss' },
  { key:'tienphong', label:'Báo Tiền Phong', icon:'📰', type:'rss', max:50,
    base:'https://tienphong.vn', url:'https://tienphong.vn/rss/xa-hoi-2.rss' },
  { key:'znews', label:'ZNews', icon:'📰', type:'rss', max:50,
    base:'https://znews.vn', url:'https://znews.vn/rss/suc-khoe.rss' },
];

async function get(url){
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 22000);
  try {
    const r = await fetch(url, { headers:{ 'User-Agent':UA, 'Accept':'*/*' }, redirect:'follow', signal:ac.signal });
    if (!r.ok) return '';
    return await r.text();
  } catch { return ''; } finally { clearTimeout(t); }
}

function decode(s){
  return (s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
    .replace(/&#0?39;|&apos;/g,"'").replace(/&nbsp;/g,' ')
    .replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n))
    .replace(/&amp;/g,'&')
    .replace(/\s+/g,' ').trim();
}

// Làm sạch tóm tắt: giải mã HTML nhiều lớp (Chi cục mã hóa 2 lần), bỏ thẻ, bỏ "Trích nguồn"/đường link, bỏ tiền tố "(Dân trí) -"
const NAMED = { amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',agrave:'à',aacute:'á',acirc:'â',atilde:'ã',egrave:'è',eacute:'é',ecirc:'ê',
  igrave:'ì',iacute:'í',ograve:'ò',oacute:'ó',ocirc:'ô',otilde:'õ',ugrave:'ù',uacute:'ú',yacute:'ý',Agrave:'À',Aacute:'Á',Acirc:'Â',Atilde:'Ã',
  Egrave:'È',Eacute:'É',Ecirc:'Ê',Igrave:'Ì',Iacute:'Í',Ograve:'Ò',Oacute:'Ó',Ocirc:'Ô',Otilde:'Õ',Ugrave:'Ù',Uacute:'Ú',Yacute:'Ý',
  ndash:'–',mdash:'—',hellip:'…',ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’' };
function cleanText(s){
  let t = String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let i = 0; i < 3; i++) {
    t = t.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
         .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
         .replace(/&([a-z]+);/gi, (m, n) => (NAMED[n] != null ? NAMED[n] : m));
  }
  return t.replace(/<[^>]*>/g, ' ')
    .replace(/Trích nguồn\s*:?\s*\S*/gi, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*\((?:Dân trí|Dân Trí|NLĐO|VTC News)\)\s*[-–—:]\s*/i, '')
    .replace(/\s+/g, ' ').trim();
}

// Lấy ẢNH BÀI: image.axd (Chi cục) -> og:image -> media/enclosure/<img> (bỏ ảnh quảng cáo/giao diện).
function firstImg(html, base){
  if (!html) return '';
  const h = html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"')
    .replace(/&#0?39;|&apos;/g,"'").replace(/&amp;/g,'&');
  const JUNK = /quang[_-]?cao|\/qc\/|banner|\blogo\b|sprite|placeholder|avatar|no[_-]?image|default|\/ads?[\/_.]/i;
  const abs = u => {
    u = (u || '').trim();
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('//')) return 'https:' + u;
    return (base || 'https://chicuccntyhcm.gov.vn').replace(/\/$/, '') + '/' + u.replace(/^\//, '');
  };
  // 1) Chi cục: ảnh nội dung image.axd
  let m = h.match(/[^"'\s>)]*image\.axd\?picture=[^"'\s>)]+/i);
  if (m) return abs(m[0]);
  // 2) og:image — ảnh đại diện bài chuẩn
  m = h.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
   || h.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (m && !JUNK.test(m[1])) return abs(m[1]);
  // 3) media:content / enclosure / <img> — lấy ảnh đầu tiên không phải quảng cáo/giao diện
  const cands = []; let r;
  const reMedia = /(?:enclosure|media:content|media:thumbnail)[^>]+url=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/ig;
  while ((r = reMedia.exec(h))) cands.push(r[1]);
  const reImg = /<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/ig;
  while ((r = reImg.exec(h))) cands.push(r[1]);
  for (const u of cands) if (!JUNK.test(u)) return abs(u);
  return '';
}

function item(src, title, link, date, image){
  return { title, link, date: date || '', image: image || '', source: src.key, label: src.label, icon: src.icon };
}

function parseRss(xml, src){
  const out = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = decode((b.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    let link = ((b.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '').trim();
    if (!link) { const a = b.match(/<link[^>]+href="([^"]+)"/i); if (a) link = a[1]; }
    link = decode(link);
    const date = decode((b.match(/<(pubDate|updated|published)[^>]*>([\s\S]*?)<\/\1>/i) || [])[2] || '');
    const desc = (b.match(/<(description|content:encoded|summary)[^>]*>([\s\S]*?)<\/\1>/i) || [])[2] || '';
    const image = firstImg(desc, src.base || '') || firstImg(b, src.base || '');
    if (!title || !/^https?:/.test(link)) continue;
    if (src.gnews) {
      // Tiêu đề Google có dạng "Nội dung - Tên báo" -> tách tên báo làm nhãn
      const i = title.lastIndexOf(' - ');
      let t = title, paper = '';
      if (i > 12 && title.length - i < 40) { t = title.slice(0, i).trim(); paper = title.slice(i + 3).trim(); }
      // <source url="https://bao.vn">Tên báo</source> -> LOGO nguồn (favicon) + tên đẹp
      const sm = b.match(/<source[^>]+url="([^"]+)"[^>]*>([\s\S]*?)<\/source>/i);
      let dom = '', name = paper;
      if (sm) {
        dom = sm[1].replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
        const sn = decode(sm[2]);
        if (sn && !/^[a-z0-9.\-]+\.[a-z]{2,}$/i.test(sn)) name = sn;
      }
      const it = item(src, t, link, date, dom ? 'https://www.google.com/s2/favicons?domain=' + dom + '&sz=128' : '');
      it.label = name || paper || dom || src.label;
      out.push(it);
    } else {
      const it = item(src, title, link, date, image);
      const sapo = cleanText(desc);
      if (sapo && sapo.length > 30) it.desc = sapo.length > 240 ? sapo.slice(0, 240).replace(/\s+\S*$/, '') + '…' : sapo;
      out.push(it);
    }
  }
  return out;
}

function parseHtml(html, src){
  const out = []; const seen = new Set();
  src.re.lastIndex = 0; let m;
  while ((m = src.re.exec(html))) {
    let link = m[1]; const title = decode(m[2]);
    if (link.startsWith('/')) link = src.base + link;
    if (title.length < 18 || seen.has(link)) continue;
    seen.add(link); out.push(item(src, title, link, '', ''));
    if (out.length >= 8) break;
  }
  return out;
}

// Thu thập SONG SONG tất cả nguồn (nhanh hơn nhiều so với tuần tự)
const results = await Promise.all(SOURCES.map(async (src) => {
  try {
    const txt = await get(src.url);
    if (!txt) { console.log(src.key, '-> 0 (empty)'); return []; }
    const items = (src.type === 'rss' ? parseRss(txt, src) : parseHtml(txt, src)).slice(0, src.max || 10);
    console.log(src.key, '->', items.length);
    return items;
  } catch (e) { console.log(src.key, '-> ERR', e.message); return []; }
}));
const all = results.flat();

// Bổ sung ảnh cho bài Chi cục còn thiếu (song song)
await Promise.all(all.map(async (it) => {
  if (it.image || it.source !== 'chicuccntyhcm') return;
  try { it.image = firstImg(await get(it.link), 'https://chicuccntyhcm.gov.vn'); } catch {}
}));

// ═══ LỌC CHUYÊN NGÀNH (chăn nuôi – thú y – ATTP nguồn gốc động vật) ═══
// Thuật ngữ chuyên ngành: có là đạt
const STRONG = ['chăn nuôi','thú y','gia súc','gia cầm','vật nuôi','dịch tả heo','tả lợn','lở mồm','long móng','cúm gia cầm','h5n1','h5n6','h5n8',
  'bệnh dại','chó dại','viêm da nổi cục','tai xanh','heo hơi','lợn hơi','giết mổ','kiểm dịch','thức ăn chăn nuôi','thuốc thú y','con giống',
  'an toàn thực phẩm','bò sữa','an toàn sinh học','bệnh động vật'];
// Tên vật nuôi: chỉ đạt khi đi kèm ngữ cảnh chăn nuôi/thị trường/dịch bệnh
const ANIMAL = new Set(['heo','lợn','bò','gà','vịt','ngan','dê','trâu','yến','tôm','trứng','thịt','chó','mèo','cừu','ngựa']);
const CONTEXT = ['nuôi','đàn','trại','giá','dịch','bệnh','tiêm','vắc','vaccine','xuất khẩu','nhập khẩu','thị trường','chuồng','giống','buôn',
  'vận chuyển','lậu','chất cấm','kiểm tra','cắn','tiêu thụ','sản lượng','chế biến','nông nghiệp','nông sản','trang trại','thủy sản'];
// Chủ đề y tế người / tài chính: loại nếu không có thuật ngữ chuyên ngành
const EXCLUDE = ['thụ tinh','ống nghiệm','sinh con','bệnh nhân','bác sĩ','ung thư','phẫu thuật','nội soi','mang thai','sản phụ','sơ sinh',
  'tim mạch','đột quỵ','chứng khoán','cổ phiếu','bất động sản','ngân hàng','bệnh viện','robot','vòi trứng','cổ đại','khảo cổ','vật liệu'];
const words = t => t.replace(/[^0-9a-zà-ỹđ]+/g, ' ').split(' ');
const isTopical = t => {
  t = (t || '').toLowerCase();
  if (STRONG.some(k => t.includes(k))) return true;
  if (EXCLUDE.some(k => t.includes(k))) return false;
  return words(t).some(w => ANIMAL.has(w)) && CONTEXT.some(k => t.includes(k));
};
// ═══ PHÂN LOẠI CHUYÊN MỤC ═══
const CATS = [
  ['dichbenh', ['dịch','bệnh dại','tả heo','tả lợn','lở mồm','cúm','h5n','viêm da','tai xanh','tiêm phòng','vắc','vaccine','ổ dịch','kiểm dịch','cắn','an toàn sinh học']],
  ['attp', ['an toàn thực phẩm','attp','chất cấm','giết mổ','ngộ độc','thực phẩm bẩn','truy xuất','lậu','không rõ nguồn gốc','tồn dư','salbutamol']],
  ['thitruong', ['giá heo','giá lợn','giá gà','giá thịt','giá trứng','giá cả','giá bán','giá rẻ','giá thức ăn','tăng giá','giảm giá','thị trường','xuất khẩu','nhập khẩu','tiêu thụ','xuất siêu','kim ngạch','nguồn cung','sản lượng']],
  ['chinhsach', ['nghị định','thông tư','quyết định','luật','chính sách','quy định','chỉ thị','công văn','đề án','kế hoạch','ubnd','bộ trưởng','thủ tướng']],
  ['kythuat', ['kỹ thuật','nghiên cứu','công nghệ','mô hình','ứng dụng','khoa học','thức ăn chăn nuôi','quy trình','chuyển đổi số']],
];
const classify = t => { t = (t || '').toLowerCase(); for (const [k, kws] of CATS) if (kws.some(w => t.includes(w))) return k; return 'channuoi'; };

// Bỏ trùng theo LINK và theo TIÊU ĐỀ chuẩn hoá (bắt bài trùng giữa các chuyên mục)
const norm = s => (s || '').toLowerCase().replace(/[^0-9a-zà-ỹđ]+/g, ' ').replace(/\s+/g, ' ').trim();
// KHO TIN CUỐN CHIẾU: gộp tin cũ còn trong hạn 21 ngày → nguồn lỗi/bị chặn tạm thời không làm teo feed
let prev = [];
try {
  const cutoff = Date.now() - 21 * 864e5;
  prev = (JSON.parse(readFileSync('news.json', 'utf8')).items || []).filter(x => (Date.parse(x.date) || 0) >= cutoff);
} catch {}
const seenLink = new Set(), seenTitle = new Set(), uniq = [];
for (const it of all.concat(prev)) {
  if (it.source !== 'chicuccntyhcm' && !isTopical(it.title)) continue;
  const lk = (it.link || '').toLowerCase(), tk = norm(it.title);
  if ((lk && seenLink.has(lk)) || (tk && seenTitle.has(tk))) continue;
  if (lk) seenLink.add(lk); if (tk) seenTitle.add(tk);
  if (it.desc) { it.desc = cleanText(it.desc); if (it.desc.length < 30) delete it.desc; }
  it.cat = classify(it.title); if (it.cat === 'channuoi' && it.desc) it.cat = classify(it.desc);
  uniq.push(it);
}
// Sắp sẵn: ưu tiên bài CÓ ẢNH GỐC, rồi theo NGÀY mới nhất
const realImg = x => x.image && !/s2\/favicons|\.ico/i.test(x.image);
uniq.sort((a, b) => (realImg(b) ? 1 : 0) - (realImg(a) ? 1 : 0) || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

const out = { updated: new Date().toISOString(), count: Math.min(uniq.length, 80), items: uniq.slice(0, 80) };
writeFileSync('news.json', JSON.stringify(out, null, 1));
console.log('TOTAL', out.count, '| có ảnh gốc:', out.items.filter(realImg).length);

// ═══════════ GIÁ SẢN PHẨM CHĂN NUÔI (nguồn chính thức: trang chủ Chi cục CNTY HCM) ═══════════
function parsePrices(html){
  const dec = s => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  let txt = dec(html);
  const cut = txt.search(/THĂM DÒ|function showPoll/i); if (cut > 0) txt = txt.slice(0, cut);
  const dm = txt.match(/tính đến ngày\s*([0-9]{1,2}\/[0-9]{1,2}\/[0-9]{4})/i);
  const date = dm ? dm[1] : '';
  const H = {
    company:  'Giá sản phẩm chăn nuôi tại công ty',
    farm:     'Giá sản phẩm chăn nuôi tại hộ dân',
    egg:      'Giá trứng gia cầm',
    slaughter:'Giá sản phẩm chăn nuôi tại cơ sở giết mổ'
  };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const anyH = '(?:' + Object.values(H).map(esc).join('|') + ')';
  const items = []; const seen = new Set();
  for (const key of Object.keys(H)) {
    const m = txt.match(new RegExp(esc(H[key]) + '([\\s\\S]*?)(?=' + anyH + '|$)', 'i'));
    if (!m) continue;
    const ire = /-\s*([^:]+?):\s*([0-9][0-9.\s]*(?:-\s*[0-9.\s]*)?\s*đ\s*\/?\s*(?:kg|quả|con)?)/gi;
    let r;
    while ((r = ire.exec(m[1]))) {
      const name = r[1].trim();
      let value = r[2].replace(/\s+/g, ' ').replace(/(\d)\s*đ/, '$1 đ').replace(/đ\s*\/\s*/, 'đ/').trim();
      if (key === 'egg') value = value.replace(/đ\/kg/, 'đ/quả');   // nguồn ghi nhầm đơn vị trứng
      const num = parseInt(((r[2].match(/[0-9.]+/) || [''])[0]).replace(/\./g, ''), 10) || null;
      const dk = key + '|' + name;
      if (name && /[0-9]/.test(value) && !seen.has(dk)) { seen.add(dk); items.push({ group: key, name, value, num }); }
    }
  }
  return { date, items };
}

try {
  const ph = await get('https://chicuccntyhcm.gov.vn/default.aspx');
  const pr = parsePrices(ph);
  if (pr && pr.items.length >= 6) {
    // Đọc giá cũ để tính xu hướng ▲▼=
    let prevMap = {};
    try { (JSON.parse(readFileSync('prices.json', 'utf8')).items || []).forEach(x => { prevMap[x.group + '|' + x.name] = x.num; }); } catch {}
    pr.items.forEach(x => {
      const old = prevMap[x.group + '|' + x.name];
      x.trend = (old == null || x.num == null || x.num === old) ? 'same' : (x.num > old ? 'up' : 'down');
    });
    const pout = { updated: new Date().toISOString(), date: pr.date, source: 'chicuccntyhcm.gov.vn', count: pr.items.length, items: pr.items };
    writeFileSync('prices.json', JSON.stringify(pout, null, 1));
    console.log('PRICES', pr.items.length, '| ngày', pr.date);
  } else {
    console.log('PRICES -> 0 (không đọc được, giữ prices.json cũ)');
  }
} catch (e) { console.log('PRICES ERR', e.message); }

// ═══════════ KHOA HỌC – CÔNG NGHỆ (channuoivietnam.com — chuyên mục KH&CN) ═══════════
// API trả toàn bộ danh mục (~47MB) nên chỉ cập nhật tối đa ~1 lần/ngày.
try {
  let need = true;
  try {
    const old = JSON.parse(readFileSync('khcn.json', 'utf8'));
    if (old.updated && (Date.now() - new Date(old.updated).getTime()) < 4 * 3600 * 1000) need = false;
  } catch {}
  if (!need) {
    console.log('KHCN -> còn mới (<4h), bỏ qua');
  } else {
    const KHCN_ID = 'fca53d3b-2302-4166-abfb-c50364a14fa6';
    const CAT = 'https://channuoivietnam.com/portal-type-news/' + KHCN_ID;
    const ac = new AbortController();
    const to = setTimeout(() => ac.abort(), 90000);
    const r = await fetch('https://channuoivietnam.com/sys_news.ctr/get_list_news/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'Referer': 'https://channuoivietnam.com/' },
      body: JSON.stringify({ id: KHCN_ID, page: 1 }),
      signal: ac.signal
    }).finally(() => clearTimeout(to));
    if (!r.ok) { console.log('KHCN -> HTTP', r.status); }
    else {
      const j = await r.json();
      let list = (j.list_news || []).filter(x => x.tieu_de && x.ngay_dang);
      list.sort((a, b) => new Date(b.ngay_dang) - new Date(a.ngay_dang));
      const items = list.slice(0, 15).map(x => ({
        title: String(x.tieu_de).replace(/\s+/g, ' ').trim(),
        // Dẫn thẳng tới BÀI GỐC (trang chi tiết), không phải trang chuyên mục
        link: x.id ? ('https://channuoivietnam.com/portal-news-detail/' + x.id) : CAT,
        date: x.ngay_dang,
        image: x.hinh_anh ? ('https://channuoivietnam.com' + (String(x.hinh_anh).startsWith('/') ? x.hinh_anh : '/' + x.hinh_anh)) : '',
        source: 'khcn', label: 'KH–CN · Chăn nuôi VN', icon: '🔬'
      }));
      writeFileSync('khcn.json', JSON.stringify({ updated: new Date().toISOString(), category: j.type_news_name || 'Khoa học công nghệ', source: CAT, count: items.length, items }, null, 1));
      console.log('KHCN', items.length, '| mới nhất', list[0] && list[0].ngay_dang);
    }
  }
} catch (e) { console.log('KHCN ERR', e.message); }

// ═══════════ VĂN BẢN PHÁP LUẬT MỚI (channuoivietnam.com — chuyên mục "Văn bản chung") ═══════════
const ENT = { amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',
  agrave:'à',aacute:'á',acirc:'â',atilde:'ã',egrave:'è',eacute:'é',ecirc:'ê',igrave:'ì',iacute:'í',
  ograve:'ò',oacute:'ó',ocirc:'ô',otilde:'õ',ugrave:'ù',uacute:'ú',yacute:'ý',ntilde:'ñ',ccedil:'ç',
  Agrave:'À',Aacute:'Á',Acirc:'Â',Atilde:'Ã',Egrave:'È',Eacute:'É',Ecirc:'Ê',Igrave:'Ì',Iacute:'Í',
  Ograve:'Ò',Oacute:'Ó',Ocirc:'Ô',Otilde:'Õ',Ugrave:'Ù',Uacute:'Ú',Yacute:'Ý',ndash:'–',mdash:'—',hellip:'…' };
function htmlEnt(s){
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&([a-z]+);/gi, (m, n) => (ENT[n] != null ? ENT[n] : m))
    .replace(/\s+/g, ' ').trim();
}

try {
  const FILE_ID = '35a7576b-70e1-4fcd-844d-142049f7b9bc';
  const CAT = 'https://channuoivietnam.com/portal-file/' + FILE_ID;
  const ac = new AbortController();
  const to = setTimeout(() => ac.abort(), 40000);
  const r = await fetch('https://channuoivietnam.com/sys_file.ctr/get_list_file/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'Referer': 'https://channuoivietnam.com/' },
    body: JSON.stringify({ id: FILE_ID, page: 1 }),
    signal: ac.signal
  }).finally(() => clearTimeout(to));
  if (!r.ok) { console.log('VANBAN -> HTTP', r.status); }
  else {
    const j = await r.json();
    let list = (j.list_file || []).filter(x => x.name && x.ngay_xuat_ban);
    list.sort((a, b) => new Date(b.ngay_xuat_ban) - new Date(a.ngay_xuat_ban));
    const items = list.slice(0, 12).map(x => ({
      code: String(x.name).replace(/\s+/g, ' ').trim(),
      title: htmlEnt(x.content),
      date: x.ngay_xuat_ban,
      link: CAT,
      pdf: (x.id && x.file_name) ? ('https://channuoivietnam.com/sys_file.ctr/downloadFile?id=' + x.id + '&file_name=' + encodeURIComponent(x.file_name)) : '',
      file: x.file_name || ''
    }));
    writeFileSync('vanban.json', JSON.stringify({ updated: new Date().toISOString(), category: j.type_name || 'Văn bản chung', source: CAT, count: items.length, items }, null, 1));
    console.log('VANBAN', items.length, '| mới nhất', list[0] && list[0].ngay_xuat_ban);
  }
} catch (e) { console.log('VANBAN ERR', e.message); }
