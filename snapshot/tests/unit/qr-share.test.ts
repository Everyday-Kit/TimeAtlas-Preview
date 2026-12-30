import test from "node:test";
import assert from "node:assert/strict";
import { cities } from "../../src/data/cities";
import { fixed, regional } from "../../src/data/zones";
import { numericClockId, clockFromNumeric } from "../../src/data/share-codes";
import { qrFragments, decodeQrShare, qrShareParam } from "../../src/domain/qr-codec";
import { selectShareQr, shareQr } from "../../src/domain/share-qr";
import { encodeShare } from "../../src/domain/share-codec";
import { validateShare } from "../../src/domain/meeting";
import type { Share } from "../../src/domain/types";

const ids = [...cities,...regional,...fixed].map(c=>c.id).concat("browser-local");
const has = (id:string)=>ids.includes(id);
const base: Share = {home:"guangzhou",others:["new-york","london","sydney","tokyo","hong-kong"],format:24,dst:true,instant:Date.UTC(2026,11,30,8),duration:30};
const root = "https://everyday-kit.github.io/TimeAtlas/";
test("QR IDs are immutable and unique, popular clocks are shortest",()=>{
  assert.deepEqual([base.home,...base.others].map(numericClockId),[0,1,2,3,4,5]);
  const numeric=ids.map(numericClockId);
  assert.equal(new Set(numeric).size,ids.length);
  assert.deepEqual(numeric.map(clockFromNumeric),ids);
  assert.equal(numericClockId("fixed-utc-m720"),160);
  assert.equal(numericClockId("fixed-utc-p840"),264);
  assert.throws(()=>clockFromNumeric(159));
});
test("QR fragments round-trip every catalog clock, historical range and Unicode metadata",()=>{
  const cases:Share[]=[base,
    {...base,home:"browser-local",others:ids.filter(id=>id!=="browser-local"),localZone:"Asia/Shanghai",instant:Date.UTC(1900,0,1),duration:719,title:"同步会议 🚀",description:"A.B / 中文 & ?# + %"},
    {...base,home:"zone-et",others:["fixed-utc-m330","fixed-utc-p840"],instant:Date.UTC(2101,0,2),duration:720,format:12,dst:false},
    {...base,home:"london",others:["sydney"],instant:1793511000000,duration:undefined},
  ];
  for(const duration of [undefined,1,15,30,45,60,90,120,180,720]) for(const format of [12,24] as const) for(const dst of [true,false])
    cases.push({...base,duration,format,dst});
  for(const value of cases) for(const fragment of qrFragments(value)) {
    const url=new URL(root+fragment);
    assert.equal(url.hash,fragment);
    assert.deepEqual(decodeQrShare(qrShareParam(url.hash)!,has),validateShare(value,has));
  }
  assert.equal(qrFragments(base)[0],"#Q5TA6402B.W1P");
  assert.equal(qrFragments(cases[3]!)[0],"#QWLT2ZPWI");
  assert.equal(qrShareParam("#settings"),null);
  assert.throws(()=>qrFragments({...base,instant:base.instant!+1}));
  for(const p of ["Q","Q0","Q?","N-1","B!","Q1","Z123",qrFragments(base)[0]!.slice(1)+"0"])
    assert.throws(()=>decodeQrShare(p,has),p);
  assert.throws(()=>decodeQrShare(qrFragments(base)[0]!.slice(1),()=>false));
});
test("QR selection actually reduces matrix size and preserves the link data",()=>{
  const plain=root+"?s="+encodeShare(base);
  const chosen=selectShareQr(root,plain,base);
  assert.ok(chosen.qr.size<shareQr(plain).size);
  assert.ok(chosen.url.length<plain.length);
  const url=new URL(chosen.url);
  assert.equal(url.pathname,"/TimeAtlas/");
  assert.deepEqual(decodeQrShare(qrShareParam(url.hash)!,has),validateShare(base,has));
  assert.equal(shareQr(chosen.url).size,chosen.qr.size);
  console.log("six-city QR:",chosen.url,chosen.url.length,"characters",chosen.qr.size+"x"+chosen.qr.size,"vs",shareQr(plain).size+"x"+shareQr(plain).size,"ECC",chosen.qr.errorCorrectionLevel.ordinal);
  const legacy=root+"?atlas="+encodeURIComponent(JSON.stringify({...base,instant:base.instant!+1}));
  assert.equal(selectShareQr(root,legacy,{...base,instant:base.instant!+1}).url,legacy);
});
