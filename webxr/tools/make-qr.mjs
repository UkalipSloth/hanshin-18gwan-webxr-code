// 18관 탐험 QR 코드 생성기 (진짜 QR 5개 + 가짜/서브힌트 QR 6개)
// 사용법:  node tools/make-qr.mjs <기본주소> [출력폴더]
//   예) 휴대폰 테스트:  node tools/make-qr.mjs https://192.168.0.17:3000/
//   예) 실제 배포:      node tools/make-qr.mjs https://hanshin-xr.example.com/
// 결과: <출력폴더>/QR_{id}.png (인쇄용 고해상도) + print.html (A4 인쇄용 시트) + 설치목록.csv
//
// ⚠ 인쇄되는 QR 카드에는 진짜/가짜 구분이 없습니다 (모두 "18관 탐험 QR").
//    구분은 카드 아래 점선 밖의 '관리용 코드'로만 표시 → 붙이기 전에 잘라 내세요.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const here = path.dirname(fileURLToPath(import.meta.url));
const scenario = JSON.parse(fs.readFileSync(path.join(here, "../src/data/scenario.json"), "utf8"));

const base = process.argv[2];
if (!base) { console.error("기본 주소를 넣어 주세요. 예) node tools/make-qr.mjs https://192.168.0.17:3000/"); process.exit(1); }
const host = new URL(base).host.replace(/[:]/g, "_");
const out = path.resolve(process.argv[3] ?? path.join(here, "../../../../QR", host));
fs.mkdirSync(out, { recursive: true });

const urlFor = (qr) => { const u = new URL(base); u.searchParams.set("qr", String(qr)); return u.toString(); };

// 설치 목록: 진짜 QR + 그 스테이지의 가짜 QR
const items = [];
for (const f of scenario.floors) {
    items.push({ id: f.qr, label: f.id.replace("F", ""), kind: "진짜", stage: f.floor, where: f.place ?? "", note: f.label });
    for (const k of scenario.fakes.filter(x => x.for === f.id))
        items.push({ id: k.qr, label: k.id, kind: "가짜", stage: f.floor, where: k.spot ?? "(작성자 지정)", note: k.kind === "code" ? `서브힌트 A: 강의실 번호 ${f.subHints?.code ?? ""}` : "서브힌트 B: 진짜 QR 위치 사진" });
}

const qrColor = { dark: "#1b2a6b", light: "#ffffff" };
for (const it of items) {
    it.url = urlFor(it.id);
    it.file = `QR_${it.label}.png`;
    // 오류정정 H(30%): 조금 긁히거나 가려져도 인식
    await QRCode.toFile(path.join(out, it.file), it.url, { errorCorrectionLevel: "H", width: 1200, margin: 2, color: qrColor });
    it.svg = await QRCode.toString(it.url, { type: "svg", errorCorrectionLevel: "H", margin: 1, color: qrColor });
    console.log(`${it.file.padEnd(10)} ${it.kind}  ${it.stage}  ${it.note}  →  ${it.url}`);
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>${esc(scenario.title)} QR</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: "Pretendard","Malgun Gothic",sans-serif; margin: 0; color: #1b2a6b; }
  .sheet { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6mm; }
  .wrap { break-inside: avoid; }
  .card { border: 1.5px dashed #9aa4d6; border-radius: 5mm; padding: 5mm 4mm; text-align: center; }
  .card .bar { height: 2.5mm; border-radius: 2mm; margin: -1mm -1mm 3mm; background: linear-gradient(90deg,#8f8fd6,#5b4fc4,#2e57c9); }
  .card h2 { margin: 0; font-size: 15pt; }
  .card h3 { margin: 1mm 0 2mm; font-size: 9pt; font-weight: 600; color: #4a5590; }
  .card svg { width: 46mm; height: 46mm; }
  .card .who { font-size: 8.5pt; margin-top: 1mm; }
  .admin { font-size: 7.5pt; color: #a33; margin-top: 1.5mm; text-align: center; }
  .tip { font-size: 9pt; color: #555; margin: 0 0 5mm; line-height: 1.5; }
  @media print { .tip { display: none; } }
</style></head><body>
<p class="tip">Ctrl+P → A4로 인쇄하세요. 카드에는 진짜/가짜 구분이 없어요. <b>카드 아래 빨간 관리용 코드는 점선을 따라 잘라 낸 뒤</b> 붙이세요. (이 안내문은 인쇄되지 않아요)<br>주소: ${esc(base)}</p>
<div class="sheet">
${items.map(it => `  <div class="wrap"><div class="card">
    <div class="bar"></div>
    <h2>18관 탐험 QR</h2>
    <h3>${esc(scenario.title)}</h3>
    ${it.svg}
    <div class="who">📷 휴대폰 <b>기본 카메라</b>로 찍어 주세요<br><span style="font-size:7pt;color:#8890b8">카카오톡·네이버 앱으로 찍으면 기록이 이어지지 않아요</span></div>
  </div><div class="admin">관리용: ${esc(it.label)} · ${esc(it.kind)} · ${esc(it.stage)} · ${esc(it.note)}</div></div>`).join("\n")}
</div></body></html>`;
fs.writeFileSync(path.join(out, "print.html"), html, "utf8");

// 설치 목록 (엑셀로 열기, BOM 포함)
const csv = "﻿관리코드,구분,스테이지,설치 위치,내용,주소\n" + items.map(it => [it.label, it.kind, it.stage, it.where, it.note, it.url].map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
fs.writeFileSync(path.join(out, "설치목록.csv"), csv, "utf8");
console.log(`\n인쇄용 시트: ${path.join(out, "print.html")}\n설치 목록:   ${path.join(out, "설치목록.csv")}`);
