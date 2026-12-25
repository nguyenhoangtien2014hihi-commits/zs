(() => {
  "use strict";
  if (window.__nyxQuizSolverLoaded) {
    alert("Quiz Solver đang chạy sẵn rồi he!");
    return;
  }
  window.__nyxQuizSolverLoaded = true;

  const LS_KEYS = "nyx_qs_keys_v2";
  const LS_DELAY = "nyx_qs_delay_v2";
  const LS_MODEL = "nyx_qs_model_v2";

  const MODELS = [
    "gemini-2.0-flash",
    "gemini-1.5-flash",
    "gemini-2.5-flash",
    "gemini-1.5-pro",
  ];

  let keys = [];
  let keyIdx = 0;
  let running = false;
  let stopFlag = false;
  let answeredSigs = new Set();
  let stats = { done: 0, ok: 0, fail: 0 };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ============================================================
  // UI: chấm trắng nhỏ + panel ẩn/hiện
  // ============================================================
  const dot = document.createElement("div");
  dot.id = "nyx-dot";
  dot.style.cssText = [
    "position:fixed",
    "top:10px",
    "right:10px",
    "width:12px",
    "height:12px",
    "border-radius:50%",
    "background:#ffffff",
    "opacity:0.22",
    "z-index:2147483647",
    "cursor:pointer",
    "transition:all .2s ease",
    "box-shadow:0 0 6px rgba(255,255,255,0.4)",
  ].join(";");
  document.body.appendChild(dot);

  const panel = document.createElement("div");
  panel.id = "nyx-panel";
  panel.style.cssText = [
    "position:fixed",
    "top:28px",
    "right:10px",
    "width:230px",
    "background:#111111",
    "color:#ffffff",
    "border:1px solid #2a2a2a",
    "border-radius:10px",
    "padding:10px",
    "font-family:Consolas,monospace",
    "font-size:11px",
    "z-index:2147483647",
    "display:none",
    "box-shadow:0 8px 30px rgba(0,0,0,0.85)",
  ].join(";");

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b style="color:#fff;font-size:12px">QUIZ SOLVER</b>
      <span id="nyx-close" style="cursor:pointer;color:#888;font-weight:bold;padding:0 4px">×</span>
    </div>
    <textarea id="nyx-keys" placeholder="Mỗi dòng 1 key (AQ.Ab8... hoặc AIza...)" style="width:100%;height:56px;background:#0a0a0a;color:#fff;border:1px solid #2a2a2a;border-radius:6px;padding:6px;font-size:10px;font-family:monospace;resize:vertical;outline:none"></textarea>
    <div style="display:flex;gap:6px;margin-top:6px">
      <button id="nyx-save" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:5px;cursor:pointer;font-size:11px">Lưu key</button>
      <button id="nyx-clear" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:5px;cursor:pointer;font-size:11px">Xoá key</button>
    </div>
    <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
      <span style="color:#888">Delay(ms)</span>
      <input id="nyx-delay" type="number" value="2000" min="300" step="100" style="flex:1;background:#0a0a0a;color:#fff;border:1px solid #2a2a2a;border-radius:6px;padding:4px;font-size:11px;outline:none">
    </div>
    <div style="display:flex;gap:6px;margin-top:8px">
      <button id="nyx-start" style="flex:1;background:#fff;color:#000;border:none;border-radius:6px;padding:7px;font-weight:bold;cursor:pointer;font-size:11px">START</button>
      <button id="nyx-stop" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:7px;cursor:pointer;font-size:11px" disabled>STOP</button>
    </div>
    <div id="nyx-status" style="margin-top:8px;color:#888;font-size:10px;line-height:1.4;border-top:1px solid #222;padding-top:6px;white-space:pre-wrap">Sẵn sàng.</div>
  `;
  document.body.appendChild(panel);

  const $ = (id) => document.getElementById(id);
  const keysEl = $("nyx-keys");
  const delayEl = $("nyx-delay");
  const statusEl = $("nyx-status");
  const startBtn = $("nyx-start");
  const stopBtn = $("nyx-stop");

  function setStatus(msg, color = "#888") {
    statusEl.innerHTML = `<span style="color:${color}">●</span> ${msg}`;
  }

  function loadKeys() {
    try {
      keys = JSON.parse(localStorage.getItem(LS_KEYS) || "[]");
    } catch {
      keys = [];
    }
    if (keys.length) keysEl.value = keys.join("\n");
  }

  function saveKeysToStorage() {
    localStorage.setItem(LS_KEYS, JSON.stringify(keys));
  }

  function initSettings() {
    const d = localStorage.getItem(LS_DELAY);
    if (d) delayEl.value = d;
    loadKeys();
  }

  dot.onclick = () => {
    panel.style.display = panel.style.display === "none" ? "block" : "none";
  };
  $("nyx-close").onclick = () => {
    panel.style.display = "none";
  };

  $("nyx-save").onclick = () => {
    keys = keysEl.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 15);
    if (!keys.length) {
      setStatus("Chưa có key hợp lệ!", "#f87171");
      return;
    }
    saveKeysToStorage();
    setStatus(`Đã lưu ${keys.length} key.`, "#4ade80");
  };

  $("nyx-clear").onclick = () => {
    keys = [];
    keysEl.value = "";
    saveKeysToStorage();
    setStatus("Đã xoá key.", "#f87171");
  };

  delayEl.onchange = () => {
    localStorage.setItem(LS_DELAY, delayEl.value);
  };

  // ============================================================
  // GEMINI CALL — hỗ trợ cả key AQ. và AIza, xoay vòng key + model
  // ============================================================
  async function askGemini(question, options) {
    if (!keys.length) throw new Error("Chưa lưu key");
    const letters = ["A", "B", "C", "D", "E", "F"];
    const optLines = options.map((o, i) => `${letters[i]}. ${o}`).join("\n");
    const prompt =
      `Bạn là trợ lý giải trắc nghiệm chính xác tuyệt đối. Hãy đọc kỹ câu hỏi và các phương án, chọn đáp án ĐÚNG NHẤT. Chỉ trả về duy nhất 1 chữ cái in hoa (A, B, C, D hoặc E), không giải thích, không thêm chữ nào khác.\n\nCâu hỏi:\n${question}\n\nCác lựa chọn:\n${optLines}\n\nĐáp án:`;

    let lastErr = null;

    for (let attempt = 0; attempt < keys.length * 2; attempt++) {
      const apiKey = keys[keyIdx % keys.length];
      keyIdx++;
      const model = MODELS[attempt % MODELS.length];

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const body = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.0,
          topK: 1,
          topP: 1.0,
          maxOutputTokens: 5,
        },
        safetySettings: [
          "HARM_CATEGORY_HARASSMENT",
          "HARM_CATEGORY_HATE_SPEECH",
          "HARM_CATEGORY_SEXUALLY_EXPLICIT",
          "HARM_CATEGORY_DANGEROUS_CONTENT",
        ].map((c) => ({ category: c, threshold: "BLOCK_NONE" })),
      };

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(body),
        });
        const rawText = await res.text();
        if (!res.ok) {
          lastErr = new Error(`HTTP ${res.status}: ${rawText.slice(0, 90)}`);
          continue;
        }
        const json = JSON.parse(rawText);
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const cleaned = text.toUpperCase().replace(/[^A-F]/g, "");
        for (const ch of cleaned) {
          if (letters.indexOf(ch) !== -1 && letters.indexOf(ch) < options.length) {
            return ch;
          }
        }
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("Tất cả key/model đều lỗi");
  }

  // ============================================================
  // DOM EXTRACTOR — bắt câu hỏi & đáp án linh hoạt
  // ============================================================
  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && el.offsetParent !== null;
  }

  function findQuestions() {
    const radios = [...document.querySelectorAll('input[type="radio"]')].filter(isVisible);
    if (!radios.length) return [];

    const groups = new Map();
    for (const r of radios) {
      const name = r.name || "";
      const container =
        r.closest(".question, .cau-hoi, .quiz-item, fieldset, li, article, section, [class*='question'], [class*='answer']") ||
        r.parentElement?.parentElement ||
        document.body;
      const key = container;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }

    const result = [];
    for (const [container, items] of groups.entries()) {
      if (items.length < 2) continue;

      // Lấy text câu hỏi
      let qEl =
        container.querySelector(".question-text, .title, h1, h2, h3, h4, h5, strong, p") ||
        container;
      let qText = (qEl.innerText || container.innerText || "")
        .replace(/\s+/g, " ")
        .trim();

      const opts = items.map((r) => {
        const lbl =
          (r.id && document.querySelector(`label[for="${CSS.escape(r.id)}"]`)) ||
          r.closest("label") ||
          r.parentElement;
        return (lbl?.innerText || r.value || "")
          .replace(/\s+/g, " ")
          .trim();
      });

      // Lọc bỏ text của từng option khỏi câu hỏi nếu bị dính
      let cleanQ = qText;
      for (const o of opts) {
        if (o && o.length > 2) {
          cleanQ = cleanQ.replace(o, "");
        }
      }
      cleanQ = cleanQ.replace(/^[A-F][\.\)\:]\s*/g, "").trim().slice(0, 1000);
      if (!cleanQ || cleanQ.length < 5) cleanQ = qText.slice(0, 1000);

      const answered = items.some((r) => r.checked);
      const sig = cleanQ + "||" + opts.join("||");

      result.push({
        container,
        items,
        opts,
        qText: cleanQ,
        sig,
        answered,
      });
    }
    return result;
  }

  function clickOption(radio) {
    if (!radio) return;
    const lbl =
      (radio.id && document.querySelector(`label[for="${CSS.escape(radio.id)}"]`)) ||
      radio.closest("label") ||
      radio.parentElement;
    try {
      if (lbl) lbl.click();
      radio.click();
      radio.checked = true;
      radio.dispatchEvent(new Event("input", { bubbles: true }));
      radio.dispatchEvent(new Event("change", { bubbles: true }));
      radio.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    } catch (e) {}
  }

  function tryClickNextButton() {
    const candidates = [...document.querySelectorAll("button, a, input[type='button'], input[type='submit'], div[role='button']")].filter(isVisible);
    const re = /(tiếp|câu\s*sau|next|sau\s*đó|>|»|chuyển)/i;
    for (const el of candidates) {
      const txt = (el.innerText || el.value || "").trim();
      if (txt && re.test(txt) && !el.disabled) {
        el.click();
        return true;
      }
    }
    return false;
  }

  // ============================================================
  // AUTO LOOP
  // ============================================================
  async function autoLoop() {
    while (!stopFlag) {
      const qs = findQuestions();

      // Tìm câu chưa làm
      let target = qs.find((q) => !q.answered && !answeredSigs.has(q.sig));

      if (!target) {
        // Nếu tất cả câu trên trang đã chọn xong -> thử bấm nút chuyển câu/trang
        const clicked = tryClickNextButton();
        await sleep(clicked ? 1000 : 600);
        continue;
      }

      answeredSigs.add(target.sig);
      setStatus(`Đang giải câu ${stats.done + 1}...`, "#4ade80");

      let letter;
      try {
        letter = await askGemini(target.qText, target.opts);
      } catch (e) {
        stats.fail++;
        setStatus(`Lỗi: ${e.message.slice(0, 70)}`, "#f87171");
        await sleep(1500);
        continue;
      }

      const idx = ["A", "B", "C", "D", "E", "F"].indexOf(letter);
      if (idx >= 0 && idx < target.items.length) {
        clickOption(target.items[idx]);
        stats.done++;
        stats.ok++;
        setStatus(`Chọn ${letter} · Đúng ${stats.ok}/${stats.done} · Lỗi ${stats.fail}`, "#4ade80");
      } else {
        stats.fail++;
        setStatus(`Đáp án lạ: ${letter}`, "#f87171");
      }

      await sleep(800);

      // Nếu bài thi kiểu từng câu một, tự bấm nút Next
      if (qs.length === 1) {
        tryClickNextButton();
      }

      const delay = Math.max(300, parseInt(delayEl.value, 10) || 2000);
      await sleep(delay);
    }
    setStatus(`Đã dừng. Tổng ${stats.done} câu, lỗi ${stats.fail}.`, "#f87171");
    dot.style.background = "#ffffff";
    dot.style.opacity = "0.22";
  }

  startBtn.onclick = async () => {
    if (running) return;
    if (!keys.length) {
      // Tự đọc từ textarea nếu chưa bấm Lưu
      const raw = keysEl.value.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 15);
      if (!raw.length) {
        setStatus("Nhập key rồi bấm Lưu trước!", "#f87171");
        return;
      }
      keys = raw;
      saveKeysToStorage();
    }
    running = true;
    stopFlag = false;
    stats = { done: 0, ok: 0, fail: 0 };
    keyIdx = 0;
    answeredSigs.clear();
    startBtn.disabled = true;
    stopBtn.disabled = false;
    dot.style.background = "#4ade80";
    dot.style.opacity = "0.85";
    panel.style.display = "none"; // tự ẩn panel khi chạy
    setStatus("Bắt đầu...", "#4ade80");
    await autoLoop();
    running = false;
    startBtn.disabled = false;
    stopBtn.disabled = true;
  };

  stopBtn.onclick = () => {
    stopFlag = true;
    setStatus("Đang dừng...", "#f87171");
  };

  initSettings();
  panel.style.display = "block";
  setStatus("Nhập key → Lưu → START.", "#888");
})();
