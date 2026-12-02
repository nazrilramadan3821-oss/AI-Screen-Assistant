(function () {
  const S = window.NIKO_SOLVER;
  if (!S || document.getElementById("niko-ui")) return;
  const box = document.createElement("div");
  box.id = "niko-ui";
  box.style.cssText = "position:fixed;right:12px;bottom:90px;z-index:999999;text-align:right";
  box.innerHTML =
    '<div hidden style="width:260px;max-height:50vh;overflow:auto;background:#111;color:#fff;padding:10px;border-radius:10px;text-align:left">' +
    '<button id="niko-solve">Pindai & Jawab</button> <button id="niko-fill" disabled>Isi Jawaban</button>' +
    '<pre style="white-space:pre-wrap"></pre></div><button id="niko-open">NIKO</button>';
  document.body.appendChild(box);
  const q = s => box.querySelector(s);
  const out = q("pre"), fill = q("#niko-fill"), solve = q("#niko-solve");
  q("#niko-open").onclick = () => { q("div").hidden = !q("div").hidden; };

  // ✓ cocok | ≈ mirip (cek dulu) | ? ragu, tidak diisi | (tidak cocok)
  function baris(p, i) {
    let tanda;
    if (p.conflict) tanda = " ? ragu: cek ulang beda (" + p.alt + "), tidak diisi";
    else if (p.matched) tanda = (p.fuzzy ? " ≈ mirip, cek dulu" : " ✓") + (p.unverified ? " · belum dicek ulang" : "");
    else tanda = " (tidak cocok)";
    return (i + 1) + ". " + p.answer + tanda;
  }

  solve.onclick = async () => {
    S.reset(); fill.disabled = true; solve.disabled = true;
    out.textContent = "Memproses...";
    try {
      await S.solve();
      const pv = S.preview();
      const siap = pv.filter(p => p.matched).length;
      out.textContent = "Siap diisi: " + siap + " dari " + pv.length + "\n" + pv.map(baris).join("\n");
      fill.disabled = siap === 0;
    } catch (e) { out.textContent = e.message; }
    solve.disabled = false;
  };
  fill.onclick = () => { out.textContent += "\nTerisi: " + S.fillAnswers(); };
})();
