// 患者身体図（SVG）とタップ領域の定義。身体診察トレーナー試作版の body.js を移植したもの。
export function bodyArt(state, regionFor) {
 if(state.root!=='咽喉頭'){
  const ps=state.pose;
  if(ps==='SIT')return sitArt(state,regionFor);
  if(ps==='STAND')return standArt(state,regionFor);
  if(ps==='SUP'||ps==='PRONE')return lieArt(state,regionFor);
  if(OVERVIEW[ps])return state.root?(ps==='LEAN'?sitArt(state,regionFor):lieArt(state,regionFor)):overviewArt(state,regionFor);
 }
 const back=state.view==='back',pose=state.pose,root=state.root,zoom=!!root;
 const bg=pose==='STAND'?'<ellipse cx="160" cy="647" rx="94" ry="12" fill="#375c5817"/>':pose==='SIT'||pose==='LEAN'?'<rect x="103" y="324" width="114" height="193" rx="17" fill="#a8c4be" stroke="#89aaa2"/><path d="M105 513v108m110-108v108" stroke="#8baaa3" stroke-width="8"/><rect x="96" y="475" width="128" height="30" rx="10" fill="#b8d0c9"/>':'<rect x="67" y="8" width="186" height="647" rx="36" fill="#c6dcd7" stroke="#9fbfb6" stroke-width="2"/><rect x="76" y="17" width="168" height="629" rx="30" fill="#f8fcfa" stroke="#d7e7e2"/><rect x="104" y="23" width="112" height="106" rx="24" fill="#e1eeea" stroke="#b9d1c9"/>';
 const face=back?'<path d="M129 63Q130 22 160 23Q191 22 192 64L190 94Q185 114 160 118Q136 114 130 94Z" fill="url(#hair)" stroke="#463e39"/><path d="M140 90q20 19 40 0M145 103q15 9 30 0" stroke="#a67b65" fill="none" opacity=".45"/>':'<path d="M127 63Q125 35 145 25Q160 20 174 25Q195 33 194 62Q186 47 174 40Q150 53 128 49Z" fill="url(#hair)" stroke="#493f39"/><path d="M140 69q7-4 13 0m14 0q7-4 13 0" stroke="#795443" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M135 77q8-7 16 0-8 6-16 0m34 0q8-7 16 0-8 6-16 0" fill="#fffdf7" stroke="#8b6857" stroke-width="1"/><circle cx="143" cy="77" r="3" fill="#6b5d51"/><circle cx="177" cy="77" r="3" fill="#6b5d51"/><circle cx="143" cy="77" r="1.4" fill="#302a26"/><circle cx="177" cy="77" r="1.4" fill="#302a26"/><path d="M160 79l-5 13q5 3 10 0" stroke="#be8f75" stroke-width="1.8" fill="none"/><path d="M149 103q11 3 22 0" stroke="#986452" stroke-width="1.7" fill="none"/><path d="M148 110q12 5 24 0" stroke="#d0a38a" fill="none"/>';
 const torso=back?'<path d="M160 138v169M123 158q5 20 24 33m50-33q-5 20-24 33M125 236q12 12 23 5m47-5q-12 12-23 5" stroke="#ba8a70" stroke-width="1.7" fill="none" opacity=".8"/><path d="M115 187q15 20 31 5m59-5q-15 20-31 5" stroke="#ca9c7e" fill="none" stroke-width="3" opacity=".6"/>':'<path d="M144 142q-17 1-30 13m62-13q17 1 30 13M160 154v56m-39-31q17 17 39 13 22 4 39-13" stroke="#ba8b70" stroke-width="1.7" fill="none"/><circle cx="130" cy="185" r="2.5" fill="#b78170"/><circle cx="190" cy="185" r="2.5" fill="#b78170"/><path d="M124 218q36 12 72 0M135 242q25 8 50 0" stroke="#ca9b7d" fill="none" opacity=".65"/><path d="M156 270q4 6 8 0" stroke="#a87559" stroke-width="2" stroke-linecap="round" fill="none"/>';
 let legs='<path d="M113 334Q100 375 109 420L116 479Q110 516 115 566L118 601Q112 615 107 625Q105 636 123 637L141 637Q147 634 145 625L140 602 145 555Q152 515 146 481L157 372 160 342Z" fill="url(#skin)" stroke="#bd9179"/><path d="M207 334Q220 375 211 420L204 479Q210 516 205 566L202 601Q208 615 213 625Q215 636 197 637L179 637Q173 634 175 625L180 602 175 555Q168 515 174 481L163 372 160 342Z" fill="url(#skin)" stroke="#bd9179"/><path d="M124 391q-3 34 4 67m68-67q3 34-4 67M119 481q12-7 25 0m32 0q13-7 25 0M129 512l-1 73m63-73 1 73M117 625q11-3 24 1m62-1q-11-3-24 1" stroke="#c89c80" stroke-width="1.7" fill="none"/>';
 if(pose==='SIT'||pose==='LEAN')legs='<path d="M112 333q-10 45 1 75l13 33-3 111-9 20q-5 10 16 10h16q10-3 6-12l-5-18 10-119 3-82zM208 333q10 45-1 75l-13 33 3 111 9 20q5 10-16 10h-16q-10-3-6-12l5-18-10-119-3-82z" fill="url(#skin)" stroke="#bd9179"/><path d="M117 410q16-8 34 1m52-1q-16-8-34 1" stroke="#bc8d74" fill="none" stroke-width="2"/>';
 const patient='<g stroke-linecap="round" stroke-linejoin="round" filter="url(#sh)"><path d="M137 108v25l-29 10q-17 6-32 31l-9 70-12 65-8 35q-4 13 0 20l5 7q6 2 8-5l6-15v16q2 7 7 2l6-19q3-9 1-23l5-42 15-81 12-27 3 55q5 28-2 60l-6 29q-4 17 8 23h90q12-6 8-23l-6-29q-7-32-2-60l3-55 12 27 15 81 5 42q-2 14 1 23l6 19q5 5 7-2v-16l6 15q2 7 8 5l5-7q4-7 0-20l-8-35-12-65-9-70q-15-25-32-31l-29-10v-25Z" fill="url(#skin)" stroke="#bd9179" stroke-width="1.15"/>'+legs+'<path d="M111 300q48 15 98 0l6 50-15 43-31-6-9-43-9 43-31 6-15-43z" fill="url(#shorts)" stroke="#536e70" stroke-width="1.2"/><path d="M109 316q51 12 102 0M160 344v-25M120 391l31-6m18 0 31 6" fill="none" stroke="#6f9190" stroke-width="1.6"/><path d="M137 125q23 14 46 0" stroke="#b98268" fill="none" opacity=".85"/>'+torso+'<ellipse cx="126" cy="82" rx="7" ry="12" fill="#dbaf92" stroke="#bd9179"/><ellipse cx="194" cy="82" rx="7" ry="12" fill="#dbaf92" stroke="#bd9179"/><path d="M128 65Q126 26 160 24Q194 26 192 65l-2 31q-4 14-16 22-14 7-28 0-12-8-16-22Z" fill="url(#skin)" stroke="#bd9179"/>'+face+'<path d="M79 218q-2 13-1 29m163-29q2 13 1 29M63 337l7 1m187-1-7 1" stroke="#bb8b73" stroke-width="1.5" fill="none"/></g>';
 const defs='<defs><linearGradient id="skin" x1="0" x2="1"><stop offset="0" stop-color="#d8a98b"/><stop offset=".27" stop-color="#f2ceb0"/><stop offset=".62" stop-color="#f4d6bc"/><stop offset="1" stop-color="#c59176"/></linearGradient><linearGradient id="hair" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#51423b"/><stop offset=".55" stop-color="#69564a"/><stop offset="1" stop-color="#443934"/></linearGradient><linearGradient id="shorts"><stop stop-color="#426667"/><stop offset=".5" stop-color="#759594"/><stop offset="1" stop-color="#426667"/></linearGradient><filter id="sh"><feDropShadow dx="1" dy="3" stdDeviation="3" flood-color="#406b63" flood-opacity=".17"/></filter></defs>';
 let spots=[],vb='0 0 320 665',art=bg+patient;
 function hot(name,x,y,w,h,side='N',label='',round=10){spots.push({name,x,y,w,h,side,label,round});}
 function circle(name,x,y,r,side='N',label=''){hot(name,x-r,y-r,r*2,r*2,side,label,r)}
 const right=back?'L':'R',left=back?'R':'L';
 if(!zoom){circle('頭部',160,75,45);hot('咽喉頭',138,92,44,27);hot('頸部',134,122,52,29);hot('胸部',115,153,90,68);if(!back)hot('腹部',118,222,84,78);hot('上肢',47,171,48,198,right);hot('上肢',225,171,48,198,left);hot('下肢',105,393,52,(pose==='SIT'||pose==='LEAN')?187:240,right);hot('下肢',163,393,52,(pose==='SIT'||pose==='LEAN')?187:240,left);hot('骨盤・会陰',120,311,80,66);if(back){hot('腰背部',119,220,82,90);} }
 else if(root==='頭部'){vb='75 10 170 142';circle('頭皮',160,40,25);circle('眼球',143,77,10,right,'眼');circle('眼球',177,77,10,left,'眼');circle('瞳孔',143,77,3.6,right);circle('瞳孔',177,77,3.6,left);circle('耳介',125,82,9,right,'耳');circle('耳介',195,82,9,left,'耳');circle('鼻',160,91,10,'N','鼻');hot('顔面',135,94,50,22,'N','顔面');hot('前額',142,49,36,16,'N','前額');if(back){spots=[];circle('頭皮',160,57,33,'N','頭皮');circle('乳様突起',130,96,9,right);circle('乳様突起',190,96,9,left);}}
 else if(root==='咽喉頭'){vb='0 0 320 250';art='<rect x="10" y="10" width="300" height="230" rx="18" fill="#f9faf5" stroke="#c3dcd3"/><path d="M52 110q50-76 108-46 58-30 108 46-42 101-108 101T52 110Z" fill="#c68576" stroke="#a87063" stroke-width="2"/><path d="M63 113Q160 45 257 113Q230 182 160 185T63 113Z" fill="#854a43"/><path d="M73 108Q160 56 247 108L238 130Q160 101 82 130Z" fill="#fff9ec" stroke="#b58d80"/><path d="M91 157Q160 110 229 157Q208 191 160 193T91 157Z" fill="#d98f88" stroke="#b46f69"/><path d="M127 110q33-34 66 0l-19 18-14-10-14 10Z" fill="#e1a39b"/><path d="M160 110v18" stroke="#b77976" stroke-width="5" stroke-linecap="round"/><ellipse cx="121" cy="130" rx="13" ry="17" fill="#d48981"/><ellipse cx="199" cy="130" rx="13" ry="17" fill="#d48981"/>';hot('歯',80,92,160,28,'N','歯');circle('扁桃・咽頭',121,130,14,'R','扁桃');circle('扁桃・咽頭',199,130,14,'L','扁桃');hot('軟口蓋・咽頭',140,100,40,30,'N','軟口蓋');hot('舌',109,154,102,36,'N','舌');hot('口唇',95,192,130,20,'N','口唇');}
 else if(root==='頸部'){vb='85 96 150 100';if(back){hot('後頸部',133,119,54,33,'N','後頸部');circle('頸椎',160,139,10,'N','頸椎');}else{circle('頸部リンパ節',140,132,11,right,'リンパ節');circle('頸部リンパ節',180,132,11,left,'リンパ節');circle('甲状腺',160,149,14,'N','甲状腺');circle('頸動脈',147,146,6,right);circle('頸動脈',173,146,6,left);circle('気管',160,136,6,'N');}}
 else if(root==='胸部'){vb='72 135 176 112';if(back){hot('背側胸郭',113,149,94,88,'N');for(let i=0;i<4;i++){const n='背側肺野：'+['上部','肩甲間部','下部','最下部'][i];circle(n,135,158+i*20,8,right);circle(n,185,158+i*20,8,left);}}else{for(let i=0;i<4;i++){const n='前側肺野：'+['上部','中部','下部','側胸部'][i];circle(n,126,158+i*18,8,right);circle(n,194,158+i*18,8,left);}circle('大動脈弁領域',152,166,7,'N','A');circle('肺動脈弁領域',168,166,7,'N','P');circle('三尖弁領域',166,197,7,'N','T');circle('僧帽弁領域',186,209,8,'N','M');circle('Erb領域',168,181,6,'N','E');} }
 else if(root==='腹部'){vb='78 205 164 127';if(back){circle('肋骨脊柱角',138,248,15,right,'CVA');circle('肋骨脊柱角',182,248,15,left,'CVA');}else{const names=['右季肋部','心窩部','左季肋部','右側腹部','臍周囲','左側腹部','右下腹部','下腹部正中','左下腹部'];const short=['右季肋','心窩','左季肋','右側腹','臍周囲','左側腹','右下腹','下腹部','左下腹'];for(let i=0;i<9;i++)hot('腹部9区：'+names[i],114+(i%3)*31,222+Math.floor(i/3)*29,30,28,i%3===0?'R':i%3===2?'L':'N',short[i],4);circle('McBurney点',136,291,3.8,'R');}}
 else if(root==='腰背部'){vb='96 160 128 182';hot('脊柱',153,166,14,147,'N','脊柱');circle('肋骨脊柱角',136,237,14,right,'CVA');circle('肋骨脊柱角',184,237,14,left,'CVA');hot('腰椎',147,258,26,42,'N','腰椎');}
 else if(root==='上肢'){vb='26 128 268 255';for(let i=0;i<2;i++){const x=i?243:77,s=i?left:right;circle('肩関節',i?216:104,159,14,s,'肩');hot('上腕',x-13,175,26,51,s,'上腕');circle('肘関節',x,236,13,s,'肘');hot('前腕',x-13,250,26,68,s,'前腕');circle('手関節',x+(i?9:-9),327,12,s,'手関節');circle('手指',x+(i?11:-11),356,15,s,'手指');}}
 else if(root==='下肢'){vb='85 300 150 350';for(let i=0;i<2;i++){const x=i?190:130,s=i?left:right;circle('股関節',x,350,17,s,'股');hot('大腿',x-16,397,32,55,s,'大腿');circle('膝関節',x,pose==='SIT'||pose==='LEAN'?420:478,15,s,'膝');hot('下腿',x-14,pose==='SIT'||pose==='LEAN'?449:500,28,66,s,'下腿');circle('足関節',x,pose==='SIT'||pose==='LEAN'?550:598,12,s,'足首');circle('踵',x,pose==='SIT'||pose==='LEAN'?573:626,12,s,'踵');}}
 else if(root==='骨盤・会陰'){vb='85 280 150 145';circle('鼠径部',130,339,15,right,'鼠径');circle('鼠径部',190,339,15,left,'鼠径');}
 const escape=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
 const artSpots=spots.map((p,i)=>{
 const id=regionFor(p.name); if(!id)return '';
 const sel=state.region===id?' sel':'';
 const label=zoom&&p.label?'<text x="'+(p.x+p.w/2)+'" y="'+(p.y+p.h/2+3)+'" text-anchor="middle" font-size="'+(root==='頭部'?6:9)+'" style="font-size:'+(root==='頭部'?6:9)+'px;pointer-events:none">'+escape(p.label)+'</text>':'';
 return '<g class="hot'+sel+'" role="button" tabindex="0" data-region="'+escape(id)+'" data-side="'+p.side+'" aria-label="'+escape(p.name)+'"><title>'+escape(p.name)+'</title><rect x="'+p.x+'" y="'+p.y+'" width="'+p.w+'" height="'+p.h+'" rx="'+p.round+'"/>'+label+'</g>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+vb+'" role="img" aria-label="患者身体図 '+(back?'背面':'前面')+'">'+defs+art+artSpots+'</svg>';
}

// 座位（前面・背面）：イラスト画像（public/exam-body/sit-*.webp、400×887）の上にタップ領域を重ねる。
// 座標は画像のピクセル座標。中心線は x=200。
function sitArt(state, regionFor) {
  const back = state.view === 'back', root = state.root, zoom = !!root;
  const spots = [];
  const hot = (name, x, y, w, h, side = 'N', label = '', round = 12) => spots.push({ name, x, y, w, h, side, label, round });
  const circle = (name, x, y, r, side = 'N', label = '') => hot(name, x - r, y - r, r * 2, r * 2, side, label, r);
  // 画像の左側 = 前面では患者の右、背面では患者の左
  const imgL = back ? 'L' : 'R', imgR = back ? 'R' : 'L';
  const pair = (fn) => { fn(v => v, imgL); fn(v => 400 - v, imgR); };
  let vb = '0 0 400 887';
  if (!zoom) {
    circle('頭部', 200, 122, 80);
    if (!back) hot('咽喉頭', 172, 170, 56, 30);
    hot('頸部', 166, 206, 68, 44);
    hot('胸部', 100, 256, 200, 128);
    if (!back) hot('腹部', 126, 388, 148, 100);
    if (back) hot('腰背部', 126, 388, 148, 104);
    hot('上肢', 14, 262, 84, 380, imgL);
    hot('上肢', 302, 262, 84, 380, imgR);
    hot('骨盤・会陰', 128, 494, 144, back ? 112 : 50);
    if (back) { hot('下肢', 52, 640, 90, 200, imgL); hot('下肢', 258, 640, 90, 200, imgR); }
    else { hot('下肢', 56, 548, 126, 320, imgL); hot('下肢', 218, 548, 126, 320, imgR); }
  } else if (root === '頭部') {
    vb = '95 25 210 200';
    if (back) {
      circle('頭皮', 200, 110, 58, 'N', '頭皮');
      circle('乳様突起', 140, 172, 13, imgL);
      circle('乳様突起', 260, 172, 13, imgR);
    } else {
      circle('頭皮', 200, 72, 30);
      hot('前額', 162, 98, 76, 24, 'N', '前額');
      circle('眼球', 178, 138, 15, imgL, '眼');
      circle('眼球', 222, 138, 15, imgR, '眼');
      circle('瞳孔', 178, 138, 5, imgL);
      circle('瞳孔', 222, 138, 5, imgR);
      circle('耳介', 133, 148, 13, imgL, '耳');
      circle('耳介', 267, 148, 13, imgR, '耳');
      circle('鼻', 200, 160, 12, 'N', '鼻');
      hot('顔面', 160, 174, 80, 30, 'N', '顔面');
    }
  } else if (root === '頸部') {
    vb = '120 185 160 90';
    if (back) {
      hot('後頸部', 165, 192, 70, 56, 'N', '後頸部');
      circle('頸椎', 200, 232, 12, 'N', '頸椎');
    } else {
      circle('頸部リンパ節', 170, 222, 12, imgL, 'リンパ節');
      circle('頸部リンパ節', 230, 222, 12, imgR, 'リンパ節');
      circle('気管', 200, 222, 7);
      circle('頸動脈', 184, 236, 7, imgL);
      circle('頸動脈', 216, 236, 7, imgR);
      circle('甲状腺', 200, 246, 12, 'N', '甲状腺');
    }
  } else if (root === '胸部') {
    vb = '60 235 280 185';
    if (back) {
      hot('背側胸郭', 96, 256, 208, 150);
      ['上部', '肩甲間部', '下部', '最下部'].forEach((n, i) => {
        const x = i === 1 ? 172 : 150, y = [278, 318, 362, 400][i];
        circle('背側肺野：' + n, x, y, 14, imgL);
        circle('背側肺野：' + n, 400 - x, y, 14, imgR);
      });
    } else {
      ['上部', '中部', '下部', '側胸部'].forEach((n, i) => {
        const x = i === 3 ? 110 : 146, y = [276, 314, 352, 372][i];
        circle('前側肺野：' + n, x, y, 14, imgL);
        circle('前側肺野：' + n, 400 - x, y, 14, imgR);
      });
      circle('大動脈弁領域', 184, 290, 11, 'N', 'A');
      circle('肺動脈弁領域', 216, 290, 11, 'N', 'P');
      circle('Erb領域', 216, 318, 10, 'N', 'E');
      circle('三尖弁領域', 206, 350, 11, 'N', 'T');
      circle('僧帽弁領域', 246, 368, 12, 'N', 'M');
    }
  } else if (root === '腹部') {
    vb = '90 365 220 150';
    if (back) {
      circle('肋骨脊柱角', 160, 440, 22, imgL, 'CVA');
      circle('肋骨脊柱角', 240, 440, 22, imgR, 'CVA');
    } else {
      const names = ['右季肋部', '心窩部', '左季肋部', '右側腹部', '臍周囲', '左側腹部', '右下腹部', '下腹部正中', '左下腹部'];
      const short = ['右季肋', '心窩', '左季肋', '右側腹', '臍周囲', '左側腹', '右下腹', '下腹部', '左下腹'];
      for (let i = 0; i < 9; i++) hot('腹部9区：' + names[i], 131 + (i % 3) * 46, 390 + Math.floor(i / 3) * 33, 45, 32, i % 3 === 0 ? 'R' : i % 3 === 2 ? 'L' : 'N', short[i], 5);
      circle('McBurney点', 160, 478, 6, 'R');
    }
  } else if (root === '腰背部') {
    vb = '80 240 240 280';
    hot('脊柱', 190, 256, 20, 170, 'N', '脊柱');
    circle('肋骨脊柱角', 160, 440, 20, imgL, 'CVA');
    circle('肋骨脊柱角', 240, 440, 20, imgR, 'CVA');
    hot('腰椎', 182, 430, 36, 62, 'N', '腰椎');
  } else if (root === '上肢') {
    vb = '0 240 400 420';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      circle('肩関節', X(80), 284, 22, s, '肩');
      r('上腕', 50, 310, 42, 92, '上腕');
      circle('肘関節', X(54), 428, 20, s, '肘');
      r('前腕', 28, 452, 40, 100, '前腕');
      circle('手関節', X(34), 574, 18, s, '手関節');
      circle('手指', X(34), 616, 22, s, '手指');
    });
  } else if (root === '下肢') {
    vb = '30 500 340 387';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      if (back) {
        circle('股関節', X(138), 560, 24, s, '股');
        r('大腿', 46, 560, 44, 70, '大腿');
        circle('膝関節', X(86), 652, 18, s, '膝');
        r('下腿', 66, 674, 46, 110, '下腿');
        circle('足関節', X(92), 800, 15, s, '足首');
        circle('踵', X(100), 826, 15, s, '踵');
      } else {
        circle('股関節', X(150), 538, 22, s, '股');
        r('大腿', 84, 548, 80, 50, '大腿');
        circle('膝関節', X(108), 620, 22, s, '膝');
        r('下腿', 80, 646, 52, 140, '下腿');
        circle('足関節', X(100), 804, 16, s, '足首');
        circle('踵', X(96), 846, 16, s, '踵');
      }
    });
  } else if (root === '骨盤・会陰') {
    vb = '90 470 220 160';
    circle('鼠径部', 158, back ? 560 : 528, 22, imgL, '鼠径');
    circle('鼠径部', 242, back ? 560 : 528, 22, imgR, '鼠径');
  }
  const fig = fitFigure(state.figure, 'sit-' + (back ? 'back' : 'front'), spots, vb, root);
  vb = fig.vb;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const fs = Math.round(Number(vb.split(' ')[2]) * (root === '頭部' ? 0.04 : 0.052));
  const artSpots = fig.spots.map(p => {
    const id = regionFor(p.name); if (!id) return '';
    const sel = state.region === id ? ' sel' : '';
    const label = zoom && p.label ? '<text x="' + (p.x + p.w / 2) + '" y="' + (p.y + p.h / 2 + fs / 3) + '" text-anchor="middle" style="font-size:' + fs + 'px;pointer-events:none">' + esc(p.label) + '</text>' : '';
    return '<g class="hot' + sel + '" role="button" tabindex="0" data-region="' + esc(id) + '" data-side="' + p.side + '" aria-label="' + esc(p.name) + '"><title>' + esc(p.name) + '</title><rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="' + p.round + '"/>' + label + '</g>';
  }).join('');
  const img = '<image href="/exam-body/sit-' + (back ? 'back' : 'front') + fig.suffix + '.webp" x="0" y="0" width="400" height="887"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" role="img" aria-label="患者身体図 座位 ' + (back ? '背面' : '前面') + '">' + img + artSpots + '</svg>';
}

// ===== イラスト画像を使う体位の共通処理 =====
function figSvg(file, w, h, vb, spots, state, regionFor, zoom, labelScale, aria) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const fs = Math.round(Number(vb.split(' ')[2]) * labelScale);
  const artSpots = spots.map(p => {
    const id = regionFor(p.name); if (!id) return '';
    const sel = state.region === id ? ' sel' : '';
    const label = zoom && p.label ? '<text x="' + (p.x + p.w / 2) + '" y="' + (p.y + p.h / 2 + fs / 3) + '" text-anchor="middle" style="font-size:' + fs + 'px;pointer-events:none">' + esc(p.label) + '</text>' : '';
    return '<g class="hot' + sel + '" role="button" tabindex="0" data-region="' + esc(id) + '" data-side="' + p.side + '" aria-label="' + esc(p.name) + '"><title>' + esc(p.name) + '</title><rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="' + p.round + '"/>' + label + '</g>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" role="img" aria-label="' + esc(aria) + '"><image href="/exam-body/' + file + '.webp" x="0" y="0" width="' + w + '" height="' + h + '"/>' + artSpots + '</svg>';
}
function spotKit() {
  const spots = [];
  const hot = (name, x, y, w, h, side = 'N', label = '', round = 10) => spots.push({ name, x, y, w, h, side, label, round });
  const circle = (name, x, y, r, side = 'N', label = '') => hot(name, x - r, y - r, r * 2, r * 2, side, label, r);
  return { spots, hot, circle };
}

// 斜め・横向きの体位：全身表示はその体位のイラストに大まかなタップ領域を重ねる。
// 部位を選んだ後の拡大表示は、正面・背面の基準図（臥位／座位）に切り替える。
// 形式：[部位名, x, y, 幅, 高さ, 側]
const OVERVIEW = {
  SEMI: { file: 'semi-fowler', w: 900, h: 450, vb: '90 0 720 450', spots: [
    ['下肢', 430, 212, 310, 90, 'N'], ['骨盤・会陰', 350, 200, 110, 70, 'N'], ['腹部', 330, 160, 80, 50, 'N'],
    ['胸部', 250, 112, 110, 80, 'N'], ['上肢', 288, 222, 122, 76, 'N'], ['頸部', 240, 92, 50, 28, 'N'], ['頭部', 195, 10, 90, 88, 'N'],
  ] },
  LLD: { file: 'left-lateral', w: 900, h: 347, vb: '20 0 860 347', spots: [
    ['下肢', 50, 75, 320, 130, 'N'], ['骨盤・会陰', 372, 52, 118, 135, 'N'], ['腹部', 492, 60, 66, 122, 'N'],
    ['胸部', 560, 42, 150, 112, 'N'], ['上肢', 520, 156, 280, 50, 'N'], ['頸部', 712, 92, 40, 62, 'N'], ['頭部', 724, 58, 124, 120, 'N'],
  ] },
  RLD: { file: 'right-lateral', w: 900, h: 300, vb: '40 0 820 300', spots: [
    ['下肢', 500, 55, 330, 140, 'N'], ['骨盤・会陰', 408, 48, 112, 145, 'N'], ['腹部', 362, 60, 54, 122, 'N'],
    ['胸部', 222, 28, 140, 124, 'N'], ['上肢', 120, 160, 230, 44, 'N'], ['頸部', 204, 92, 40, 60, 'N'], ['頭部', 90, 56, 118, 116, 'N'],
  ] },
  HEADHANG: { file: 'head-hanging', w: 900, h: 300, vb: '60 20 760 270', spots: [
    ['下肢', 500, 66, 290, 88, 'N'], ['骨盤・会陰', 400, 62, 100, 86, 'N'], ['腹部', 326, 62, 74, 64, 'N'],
    ['胸部', 214, 56, 112, 68, 'N'], ['上肢', 240, 124, 240, 32, 'N'], ['頸部', 176, 84, 38, 48, 'N'], ['頭部', 84, 56, 100, 100, 'N'],
  ] },
  LITH: { file: 'lithotomy', w: 700, h: 700, vb: '50 10 600 690', spots: [
    ['下肢', 66, 252, 214, 222, 'R'], ['下肢', 420, 252, 214, 222, 'L'], ['骨盤・会陰', 262, 310, 176, 138, 'N'],
    ['腹部', 284, 240, 132, 68, 'N'], ['胸部', 268, 160, 164, 80, 'N'], ['上肢', 204, 160, 62, 296, 'R'], ['上肢', 434, 160, 62, 296, 'L'],
    ['頸部', 324, 132, 52, 28, 'N'], ['咽喉頭', 330, 104, 40, 24, 'N'], ['頭部', 296, 22, 108, 112, 'N'],
  ] },
  LEAN: { file: 'seated-forward', w: 600, h: 900, vb: '20 30 520 840', spots: [
    ['下肢', 56, 500, 240, 350, 'N'], ['骨盤・会陰', 296, 455, 188, 142, 'N'], ['腰背部', 312, 232, 116, 220, 'N'],
    ['胸部', 214, 240, 96, 150, 'N'], ['腹部', 236, 392, 74, 62, 'N'], ['上肢', 150, 456, 150, 56, 'N'],
    ['頸部', 214, 190, 64, 46, 'N'], ['頭部', 92, 56, 168, 172, 'N'],
  ] },
};
// 成人女性・小児のイラストがある体位（砕石位は成人女性のみ。小児は成人男性の図を使う）と、体格に合わせたタップ領域の上書き
const OVERVIEW_FIGURES = new Set(['SEMI', 'LLD', 'RLD', 'HEADHANG', 'LEAN']);
const OVERVIEW_FIX = {
  child: {
    SEMI: { '腹部': [300, 175, 80, 55], '骨盤・会陰': [350, 232, 120, 62], '下肢': [470, 225, 270, 80] },
    RLD: { '胸部': [222, 68, 140, 92] },
    LEAN: { '頭部': [85, 50, 190, 205], '頸部': [225, 226, 60, 30], '胸部': [214, 256, 96, 136] },
  },
};
function overviewArt(state, regionFor) {
  const o = OVERVIEW[state.pose];
  const { spots, hot } = spotKit();
  const fig = ((state.figure === 'female' || state.figure === 'child') && OVERVIEW_FIGURES.has(state.pose))
    || (state.figure === 'female' && state.pose === 'LITH') ? state.figure : null;
  const fix = (fig && OVERVIEW_FIX[fig] && OVERVIEW_FIX[fig][state.pose]) || {};
  o.spots.forEach(([n, x, y, w, h, side]) => {
    const [fx, fy, fw, fh] = fix[n] || [x, y, w, h];
    hot(n, fx, fy, fw, fh, side, '', 14);
  });
  return figSvg(o.file + (fig ? '-' + fig : ''), o.w, o.h, o.vb, spots, state, regionFor, false, 0.05, '患者身体図 ' + state.pose);
}

// 臥位の基準図：前面＝仰臥位のイラスト、背面＝腹臥位のイラスト（どちらも 444×888、中心線 x=220）
function lieArt(state, regionFor) {
  const back = state.view === 'back', root = state.root, zoom = !!root;
  const { spots, hot, circle } = spotKit();
  const imgL = back ? 'L' : 'R', imgR = back ? 'R' : 'L';
  const pair = fn => { fn(v => v, imgL); fn(v => 440 - v, imgR); };
  let vb = '40 10 360 868';
  if (!zoom) {
    if (back) {
      circle('頭部', 218, 90, 60);
      hot('頸部', 194, 142, 52, 34);
      hot('胸部', 132, 182, 176, 118);
      hot('腰背部', 150, 302, 140, 54);
      hot('骨盤・会陰', 142, 358, 156, 122);
      hot('上肢', 94, 182, 50, 310, imgL); hot('上肢', 296, 182, 50, 310, imgR);
      hot('下肢', 150, 484, 68, 340, imgL); hot('下肢', 222, 484, 68, 340, imgR);
    } else {
      circle('頭部', 220, 92, 64);
      hot('咽喉頭', 198, 124, 44, 24);
      hot('頸部', 194, 154, 52, 32);
      hot('胸部', 142, 190, 156, 110);
      hot('腹部', 148, 302, 144, 84);
      hot('骨盤・会陰', 150, 388, 140, 78);
      hot('上肢', 98, 192, 50, 312, imgL); hot('上肢', 292, 192, 50, 312, imgR);
      hot('下肢', 140, 470, 78, 382, imgL); hot('下肢', 222, 470, 78, 382, imgR);
    }
  } else if (root === '頭部') {
    vb = '135 15 170 165';
    if (back) {
      circle('頭皮', 216, 80, 44, 'N', '頭皮');
      circle('乳様突起', 186, 128, 9, imgL); circle('乳様突起', 250, 128, 9, imgR);
    } else {
      circle('頭皮', 220, 50, 22);
      hot('前額', 192, 64, 56, 20, 'N', '前額');
      circle('眼球', 202, 100, 11, imgL, '眼'); circle('眼球', 238, 100, 11, imgR, '眼');
      circle('瞳孔', 202, 100, 4, imgL); circle('瞳孔', 238, 100, 4, imgR);
      circle('耳介', 176, 106, 10, imgL, '耳'); circle('耳介', 264, 106, 10, imgR, '耳');
      circle('鼻', 220, 118, 9, 'N', '鼻');
      hot('顔面', 192, 129, 56, 24, 'N', '顔面');
    }
  } else if (root === '頸部') {
    vb = '155 132 130 72';
    if (back) {
      hot('後頸部', 196, 138, 48, 38, 'N', '後頸部');
      circle('頸椎', 220, 164, 9, 'N', '頸椎');
    } else {
      circle('頸部リンパ節', 199, 164, 9, imgL, 'リンパ節'); circle('頸部リンパ節', 241, 164, 9, imgR, 'リンパ節');
      circle('気管', 220, 164, 5);
      circle('頸動脈', 209, 175, 5, imgL); circle('頸動脈', 231, 175, 5, imgR);
      circle('甲状腺', 220, 184, 9, 'N', '甲状腺');
    }
  } else if (root === '胸部') {
    vb = '95 172 250 150';
    if (back) {
      hot('背側胸郭', 132, 182, 176, 126);
      ['上部', '肩甲間部', '下部', '最下部'].forEach((n, i) => {
        const x = i === 1 ? 198 : 184, y = [202, 232, 264, 292][i];
        circle('背側肺野：' + n, x, y, 11, imgL); circle('背側肺野：' + n, 440 - x, y, 11, imgR);
      });
    } else {
      ['上部', '中部', '下部', '側胸部'].forEach((n, i) => {
        const x = i === 3 ? 152 : 178, y = [208, 236, 264, 282][i];
        circle('前側肺野：' + n, x, y, 11, imgL); circle('前側肺野：' + n, 440 - x, y, 11, imgR);
      });
      circle('大動脈弁領域', 208, 218, 8, 'N', 'A');
      circle('肺動脈弁領域', 232, 218, 8, 'N', 'P');
      circle('Erb領域', 232, 238, 7, 'N', 'E');
      circle('三尖弁領域', 226, 262, 8, 'N', 'T');
      circle('僧帽弁領域', 256, 276, 9, 'N', 'M');
    }
  } else if (root === '腹部') {
    vb = '120 282 200 130';
    if (back) {
      circle('肋骨脊柱角', 190, 322, 16, imgL, 'CVA'); circle('肋骨脊柱角', 250, 322, 16, imgR, 'CVA');
    } else {
      const names = ['右季肋部', '心窩部', '左季肋部', '右側腹部', '臍周囲', '左側腹部', '右下腹部', '下腹部正中', '左下腹部'];
      const short = ['右季肋', '心窩', '左季肋', '右側腹', '臍周囲', '左側腹', '右下腹', '下腹部', '左下腹'];
      for (let i = 0; i < 9; i++) hot('腹部9区：' + names[i], 160 + (i % 3) * 40, 300 + Math.floor(i / 3) * 29, 39, 28, i % 3 === 0 ? 'R' : i % 3 === 2 ? 'L' : 'N', short[i], 4);
      circle('McBurney点', 182, 372, 5, 'R');
    }
  } else if (root === '腰背部') {
    vb = '110 170 220 200';
    hot('脊柱', 212, 186, 16, 122, 'N', '脊柱');
    circle('肋骨脊柱角', 190, 322, 15, imgL, 'CVA'); circle('肋骨脊柱角', 250, 322, 15, imgR, 'CVA');
    hot('腰椎', 206, 312, 28, 44, 'N', '腰椎');
  } else if (root === '上肢') {
    vb = '60 170 320 350';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      circle('肩関節', X(130), 206, 16, s, '肩');
      r('上腕', 108, 228, 36, 86, '上腕');
      circle('肘関節', X(122), 334, 15, s, '肘');
      r('前腕', 103, 352, 34, 88, '前腕');
      circle('手関節', X(118), 456, 13, s, '手関節');
      circle('手指', X(120), 488, 16, s, '手指');
    });
  } else if (root === '下肢') {
    vb = '90 400 260 470';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      if (back) {
        circle('股関節', X(186), 432, 17, s, '股');
        r('大腿', 160, 490, 52, 80, '大腿');
        circle('膝関節', X(190), 592, 15, s, '膝');
        r('下腿', 166, 612, 48, 122, '下腿');
        circle('足関節', X(186), 762, 12, s, '足首');
        circle('踵', X(182), 800, 13, s, '踵');
      } else {
        circle('股関節', X(182), 440, 17, s, '股');
        r('大腿', 150, 492, 58, 84, '大腿');
        circle('膝関節', X(180), 605, 17, s, '膝');
        r('下腿', 152, 636, 50, 122, '下腿');
        circle('足関節', X(175), 790, 13, s, '足首');
        circle('踵', X(172), 826, 13, s, '踵');
      }
    });
  } else if (root === '骨盤・会陰') {
    vb = '130 370 180 130';
    circle('鼠径部', 190, 430, 15, imgL, '鼠径'); circle('鼠径部', 250, 430, 15, imgR, '鼠径');
  }
  const fig = fitFigure(state.figure, back ? 'prone' : 'supine', spots, vb, root);
  return figSvg((back ? 'prone' : 'supine') + fig.suffix, 444, 888, fig.vb, fig.spots, state, regionFor, zoom, root === '頭部' ? 0.04 : 0.052, '患者身体図 臥位 ' + (back ? '背面' : '前面'));
}

// 立位：イラスト画像（stand-front / stand-back、400×887、中心線 x=200）
function standArt(state, regionFor) {
  const back = state.view === 'back', root = state.root, zoom = !!root;
  const { spots, hot, circle } = spotKit();
  const imgL = back ? 'L' : 'R', imgR = back ? 'R' : 'L';
  const pair = fn => { fn(v => v, imgL); fn(v => 400 - v, imgR); };
  let vb = '0 0 400 887';
  if (!zoom) {
    circle('頭部', 200, 95, 74);
    if (!back) hot('咽喉頭', 176, 128, 48, 26);
    hot('頸部', 170, 162, 60, 36);
    hot('胸部', 110, 206, 180, 112);
    if (back) hot('腰背部', 128, 322, 144, 84); else hot('腹部', 128, 320, 144, 86);
    hot('骨盤・会陰', 120, 408, 160, back ? 122 : 100);
    hot('上肢', 56, 206, 58, 330, imgL); hot('上肢', 286, 206, 58, 330, imgR);
    hot('下肢', 112, back ? 534 : 512, 86, back ? 340 : 360, imgL); hot('下肢', 202, back ? 534 : 512, 86, back ? 340 : 360, imgR);
  } else if (root === '頭部') {
    vb = '100 5 200 190';
    if (back) {
      circle('頭皮', 200, 85, 54, 'N', '頭皮');
      circle('乳様突起', 150, 140, 11, imgL); circle('乳様突起', 250, 140, 11, imgR);
    } else {
      circle('頭皮', 200, 44, 24);
      hot('前額', 166, 66, 68, 24, 'N', '前額');
      circle('眼球', 178, 103, 13, imgL, '眼'); circle('眼球', 222, 103, 13, imgR, '眼');
      circle('瞳孔', 178, 103, 5, imgL); circle('瞳孔', 222, 103, 5, imgR);
      circle('耳介', 144, 112, 12, imgL, '耳'); circle('耳介', 256, 112, 12, imgR, '耳');
      circle('鼻', 200, 125, 10, 'N', '鼻');
      hot('顔面', 166, 137, 68, 26, 'N', '顔面');
    }
  } else if (root === '頸部') {
    vb = '125 148 150 82';
    if (back) {
      hot('後頸部', 170, 156, 60, 44, 'N', '後頸部');
      circle('頸椎', 200, 186, 10, 'N', '頸椎');
    } else {
      circle('頸部リンパ節', 176, 178, 11, imgL, 'リンパ節'); circle('頸部リンパ節', 224, 178, 11, imgR, 'リンパ節');
      circle('気管', 200, 178, 6);
      circle('頸動脈', 187, 191, 6, imgL); circle('頸動脈', 213, 191, 6, imgR);
      circle('甲状腺', 200, 200, 10, 'N', '甲状腺');
    }
  } else if (root === '胸部') {
    vb = '60 190 280 170';
    if (back) {
      hot('背側胸郭', 104, 208, 192, 142);
      ['上部', '肩甲間部', '下部', '最下部'].forEach((n, i) => {
        const x = i === 1 ? 172 : 156, y = [228, 262, 298, 330][i];
        circle('背側肺野：' + n, x, y, 12, imgL); circle('背側肺野：' + n, 400 - x, y, 12, imgR);
      });
    } else {
      ['上部', '中部', '下部', '側胸部'].forEach((n, i) => {
        const x = i === 3 ? 120 : 150, y = [228, 258, 288, 302][i];
        circle('前側肺野：' + n, x, y, 12, imgL); circle('前側肺野：' + n, 400 - x, y, 12, imgR);
      });
      circle('大動脈弁領域', 186, 236, 9, 'N', 'A');
      circle('肺動脈弁領域', 214, 236, 9, 'N', 'P');
      circle('Erb領域', 214, 258, 8, 'N', 'E');
      circle('三尖弁領域', 206, 284, 9, 'N', 'T');
      circle('僧帽弁領域', 240, 298, 10, 'N', 'M');
    }
  } else if (root === '腹部') {
    vb = '100 298 200 132';
    if (back) {
      circle('肋骨脊柱角', 168, 368, 18, imgL, 'CVA'); circle('肋骨脊柱角', 232, 368, 18, imgR, 'CVA');
    } else {
      const names = ['右季肋部', '心窩部', '左季肋部', '右側腹部', '臍周囲', '左側腹部', '右下腹部', '下腹部正中', '左下腹部'];
      const short = ['右季肋', '心窩', '左季肋', '右側腹', '臍周囲', '左側腹', '右下腹', '下腹部', '左下腹'];
      for (let i = 0; i < 9; i++) hot('腹部9区：' + names[i], 134 + (i % 3) * 44, 318 + Math.floor(i / 3) * 29, 43, 28, i % 3 === 0 ? 'R' : i % 3 === 2 ? 'L' : 'N', short[i], 4);
      circle('McBurney点', 160, 392, 5, 'R');
    }
  } else if (root === '腰背部') {
    vb = '90 195 220 230';
    hot('脊柱', 191, 210, 18, 140, 'N', '脊柱');
    circle('肋骨脊柱角', 168, 368, 17, imgL, 'CVA'); circle('肋骨脊柱角', 232, 368, 17, imgR, 'CVA');
    hot('腰椎', 184, 356, 32, 50, 'N', '腰椎');
  } else if (root === '上肢') {
    vb = '20 190 360 370';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      circle('肩関節', X(100), 226, 18, s, '肩');
      r('上腕', 78, 248, 38, 86, '上腕');
      circle('肘関節', X(90), 350, 16, s, '肘');
      r('前腕', 62, 368, 40, 86, '前腕');
      circle('手関節', X(70), 470, 14, s, '手関節');
      circle('手指', X(68), 508, 18, s, '手指');
    });
  } else if (root === '下肢') {
    vb = '70 440 260 447';
    pair((X, s) => {
      const r = (name, x1, y, w, h, label) => hot(name, Math.min(X(x1), X(x1 + w)), y, w, h, s, label);
      circle('股関節', X(160), 470, 18, s, '股');
      r('大腿', 122, 536, 70, 86, '大腿');
      circle('膝関節', X(152), back ? 650 : 642, 17, s, '膝');
      r('下腿', 126, 672, 56, 128, '下腿');
      circle('足関節', X(back ? 146 : 150), 818, 13, s, '足首');
      circle('踵', X(back ? 140 : 144), 854, 14, s, '踵');
    });
  } else if (root === '骨盤・会陰') {
    vb = '100 390 200 140';
    circle('鼠径部', 166, 458, 17, imgL, '鼠径'); circle('鼠径部', 234, 458, 17, imgR, '鼠径');
  }
  const fig = fitFigure(state.figure, back ? 'stand-back' : 'stand-front', spots, vb, root);
  return figSvg((back ? 'stand-back' : 'stand-front') + fig.suffix, 400, 887, fig.vb, fig.spots, state, regionFor, zoom, root === '頭部' ? 0.04 : 0.052, '患者身体図 立位 ' + (back ? '背面' : '前面'));
}

// ===== 成人女性・小児のイラスト =====
// 成人男性の図で測ったタップ領域を、体格の違いに合わせて変換する。
//  y   ：目印（頭頂・眼・顎・肩・乳頭・臍・ウエスト・股・膝・足首・足底など）の高さの対応（[男性, 対象]）
//  sx  ：中心線からの横幅の倍率（[男性のy, 倍率]）
//  arm ：上肢だけは別に、肩と手先の高さの対応と横幅の倍率で変換する
const ARM_NAMES = new Set(['上肢', '肩関節', '上腕', '肘関節', '前腕', '手関節', '手指', '腋窩']);
const FIGURES = {
  female: {
    'stand-front': { cx: [198, 200], y: [[22, 14], [103, 97], [165, 160], [205, 198], [273, 270], [383, 380], [403, 403], [495, 495], [645, 650], [810, 810], [868, 872]],
      sx: [[0, 1.1], [165, 1.1], [205, 1.0], [887, 1.0]], arm: { y: [[205, 198], [545, 555]], sx: 1.03 } },
    'stand-back': { cx: [200, 200], y: [[22, 14], [103, 97], [165, 160], [205, 198], [273, 270], [383, 380], [403, 403], [495, 495], [645, 650], [810, 810], [868, 872]],
      sx: [[0, 1.2], [165, 1.2], [205, 1.0], [887, 1.0]], arm: { y: [[205, 198], [545, 555]], sx: 1.03 } },
    'sit-front': { cx: [200, 200], y: [[45, 15], [138, 106], [208, 180], [250, 225], [338, 310], [462, 428], [490, 455], [600, 560], [820, 820], [860, 872]],
      sx: [[0, 1.05], [208, 1.05], [250, 0.88], [490, 0.88], [560, 0.68], [887, 0.68]], arm: { y: [[250, 225], [640, 650]], sx: 0.9 } },
    'sit-back': { cx: [200, 200], y: [[45, 15], [208, 185], [250, 225], [490, 455], [600, 600], [830, 850], [860, 862]],
      sx: [[0, 1.2], [200, 1.2], [250, 0.88], [600, 0.88], [640, 0.63], [887, 0.63]], arm: { y: [[250, 225], [640, 650]], sx: 0.9 } },
    supine: { cx: [220, 218], y: [[28, 40], [100, 103], [152, 150], [185, 180], [245, 245], [343, 335], [375, 365], [445, 440], [590, 590], [760, 765], [815, 815]],
      sx: [[0, 0.95], [152, 0.95], [185, 0.9], [445, 0.9], [480, 0.93], [888, 0.93]], arm: { y: [[185, 180], [500, 495]], sx: 0.92 } },
    prone: { cx: [219, 213], y: [[28, 45], [150, 150], [185, 180], [355, 365], [445, 440], [590, 590], [740, 740], [810, 810]],
      sx: [[0, 1.1], [150, 1.1], [185, 0.9], [445, 0.9], [480, 0.93], [888, 0.93]], arm: { y: [[185, 180], [500, 495]], sx: 0.92 } },
  },
  child: {
    'stand-front': { cx: [198, 200], y: [[22, 12], [103, 130], [165, 207], [205, 240], [273, 300], [403, 470], [495, 555], [645, 660], [810, 815], [868, 872]],
      sx: [[0, 1.35], [165, 1.35], [205, 0.9], [495, 0.9], [530, 0.95], [887, 0.95]], arm: { y: [[205, 240], [545, 570]], sx: 0.95 } },
    'stand-back': { cx: [200, 200], y: [[22, 12], [103, 130], [165, 207], [205, 240], [273, 300], [403, 470], [495, 555], [645, 660], [810, 815], [868, 872]],
      sx: [[0, 1.35], [165, 1.35], [205, 0.9], [495, 0.9], [530, 0.95], [887, 0.95]], arm: { y: [[205, 240], [545, 570]], sx: 0.95 } },
    'sit-front': { cx: [200, 201], y: [[45, 25], [138, 147], [208, 228], [250, 262], [338, 335], [490, 515], [600, 600], [820, 820], [860, 868]],
      sx: [[0, 1.3], [208, 1.3], [250, 0.82], [490, 0.82], [560, 0.62], [887, 0.62]], arm: { y: [[250, 262], [640, 610]], sx: 0.84 } },
    'sit-back': { cx: [200, 200], y: [[45, 25], [208, 215], [250, 255], [490, 525], [600, 610], [830, 850], [860, 862]],
      sx: [[0, 1.3], [200, 1.3], [250, 0.82], [600, 0.82], [640, 0.5], [887, 0.5]], arm: { y: [[250, 262], [640, 610]], sx: 0.84 } },
    supine: { cx: [220, 217], y: [[28, 72], [100, 150], [152, 205], [185, 225], [245, 270], [375, 420], [445, 470], [590, 590], [760, 690], [815, 745]],
      sx: [[0, 1.2], [152, 1.2], [185, 0.9], [445, 0.9], [480, 0.8], [888, 0.8]], arm: { y: [[185, 225], [500, 480]], sx: 0.92 } },
    prone: { cx: [219, 214], y: [[28, 68], [150, 205], [185, 225], [355, 420], [445, 470], [590, 590], [740, 690], [810, 745]],
      sx: [[0, 1.2], [150, 1.2], [185, 0.9], [445, 0.9], [480, 0.8], [888, 0.8]], arm: { y: [[185, 225], [500, 480]], sx: 0.92 } },
  },
};
// 折れ線の補間（範囲外は両端の区間を延長）
function lerp(pts, v) {
  let i = 0;
  while (i < pts.length - 2 && v > pts[i + 1][0]) i++;
  const [a0, b0] = pts[i], [a1, b1] = pts[i + 1];
  return b0 + (v - a0) * (b1 - b0) / (a1 - a0);
}
function fitFigure(figure, key, spots, vb, root) {
  const f = FIGURES[figure] && FIGURES[figure][key];
  if (!f) return { spots, vb, suffix: '' };
  const r1 = v => Math.round(v * 10) / 10;
  const fit = (x, y, w, h, arm) => {
    const my = arm ? v => lerp(f.arm.y, v) : v => lerp(f.y, v);
    const sx = arm ? f.arm.sx : Math.max(0.3, lerp(f.sx, y + h / 2));
    const y0 = my(y), y1 = my(y + h);
    const cxNew = f.cx[1] + (x + w / 2 - f.cx[0]) * sx;
    return { x: r1(cxNew - w * sx / 2), y: r1(y0), w: r1(w * sx), h: r1(Math.max(4, y1 - y0)) };
  };
  const out = spots.map(p => {
    const b = fit(p.x, p.y, p.w, p.h, ARM_NAMES.has(p.name));
    return { ...p, ...b, round: Math.min(p.round, b.w / 2, b.h / 2) };
  });
  const [vx, vy, vw, vh] = vb.split(' ').map(Number);
  const full = vw >= 340 && vh >= 800;
  const b = full ? { x: vx, y: vy, w: vw, h: vh } : fit(vx, vy, vw, vh, root === '上肢');
  return { spots: out, vb: [b.x, b.y, b.w, b.h].join(' '), suffix: '-' + figure };
}
