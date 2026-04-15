import { useState, useEffect, useRef } from "react";

// ── constants ──────────────────────────────────────────────────────────────
const CATEGORIES = ["Daily Life","Business","Emotions","Travel","Small Talk","Other"];
const CAT_COLOR = {
  "Daily Life":"#3ecf8e","Business":"#5b8def","Emotions":"#e07b7b",
  "Travel":"#e8a24a","Small Talk":"#a78bfa","Other":"#94a3b8",
};
const MODEL = "claude-sonnet-4-20250514";

// ── Claude API call ────────────────────────────────────────────────────────
async function callClaude(messages, systemPrompt) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1000, system: systemPrompt, messages }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.content.filter(b => b.type === "text").map(b => b.text).join("");
}

const SYSTEM = `You are an English learning assistant that extracts expression corrections from Loora AI English tutor conversations.
Extract ALL pairs where the user said something and Loora suggested a more natural English expression.
Return ONLY a JSON array (no markdown, no extra text):
[
  {
    "myExpression": "what the user originally said",
    "naturalExpression": "Loora's more natural/correct suggestion",
    "context": "brief Korean description of when to use this (1 sentence)",
    "category": one of ["Daily Life","Business","Emotions","Travel","Small Talk","Other"],
    "tags": ["tag1","tag2"] (2-3 short English tags)
  }
]
If no corrections found, return [].`;

// ── Storage helpers ────────────────────────────────────────────────────────
async function loadData() {
  try {
    const r = await window.storage.get("loora-v2");
    return r ? JSON.parse(r.value) : [];
  } catch { return []; }
}
async function saveData(items) {
  try { await window.storage.set("loora-v2", JSON.stringify(items)); } catch {}
}

// ── Main App ───────────────────────────────────────────────────────────────
export default function App() {
  const [expressions, setExpressions] = useState([]);
  const [view, setView] = useState("list"); // list | import | detail
  const [importTab, setImportTab] = useState("text"); // text | image
  const [pasteText, setPasteText] = useState("");
  const [imgBase64, setImgBase64] = useState(null);
  const [imgPreview, setImgPreview] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [parseResult, setParseResult] = useState(null); // extracted items preview
  const [parseError, setParseError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [filterCat, setFilterCat] = useState("All");
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);


  useEffect(() => { loadData().then(d => { setExpressions(d); setLoaded(true); }); }, []);
  useEffect(() => { if (loaded) saveData(expressions); }, [expressions, loaded]);

  const filtered = expressions.filter(e => {
    const mc = filterCat === "All" || e.category === filterCat;
    const ms = !search || e.myExpression.toLowerCase().includes(search.toLowerCase())
      || e.naturalExpression.toLowerCase().includes(search.toLowerCase());
    return mc && ms;
  });
  const selected = expressions.find(e => e.id === selectedId);

  // ── Parse text ────────────────────────────────────────────────────────────
  async function handleParseText() {
    if (!pasteText.trim()) return;
    setParsing(true); setParseError(""); setParseResult(null);
    try {
      const raw = await callClaude(
        [{ role: "user", content: `Loora conversation:\n\n${pasteText}` }], SYSTEM
      );
      const items = JSON.parse(raw.replace(/```json|```/g, "").trim());
      if (!items.length) { setParseError("교정 표현을 찾지 못했어요. 텍스트를 확인해주세요."); }
      else setParseResult(items);
    } catch (e) { setParseError("분석 중 오류가 발생했어요. 다시 시도해주세요."); }
    finally { setParsing(false); }
  }

  // ── Parse image ───────────────────────────────────────────────────────────
  async function handleParseImage() {
    if (!imgBase64) return;
    setParsing(true); setParseError(""); setParseResult(null);
    try {
      const raw = await callClaude([{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imgBase64 } },
          { type: "text", text: "This is a screenshot from Loora AI English tutor. Extract all expression corrections." }
        ]
      }], SYSTEM);
      const items = JSON.parse(raw.replace(/```json|```/g, "").trim());
      if (!items.length) setParseError("교정 표현을 찾지 못했어요. 다른 스크린샷을 시도해보세요.");
      else setParseResult(items);
    } catch (e) { setParseError("분석 중 오류가 발생했어요. 다시 시도해주세요."); }
    finally { setParsing(false); }
  }

  function handleImageFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const full = e.target.result;
      setImgPreview(full);
      setImgBase64(full.split(",")[1]);
      setParseResult(null); setParseError("");
    };
    reader.readAsDataURL(file);
  }

  function handleSaveAll() {
    if (!parseResult) return;
    const newItems = parseResult.map(item => ({
      ...item, id: Date.now() + Math.random(), date: new Date().toISOString().split("T")[0],
    }));
    setExpressions(prev => [...newItems, ...prev]);
    setParseResult(null); setPasteText(""); setImgBase64(null); setImgPreview(null);
    setView("list");
  }

  function handleDelete(id) { setExpressions(p => p.filter(e => e.id !== id)); setView("list"); }

  function resetImport() {
    setPasteText(""); setImgBase64(null); setImgPreview(null);
    setParseResult(null); setParseError(""); setParsing(false);
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div style={S.root}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:ital,wght@0,400;0,500;1,400&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
        textarea:focus, input:focus { outline: none; }
        button:active { transform: scale(0.97); }
        .card-hover:hover { background: #1e293b !important; transform: translateY(-1px); }
        .chip-hover:hover { opacity: 0.8; }
        .drop-zone { transition: border-color 0.2s, background 0.2s; }
        .drop-zone:hover { border-color: #3ecf8e !important; background: rgba(62,207,142,0.04) !important; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        .fade-in { animation: fadeIn 0.3s ease; }
      `}</style>

      {/* ── HEADER ── */}
      <header style={S.header}>
        <div style={S.headerInner}>
          <div style={S.logoWrap} onClick={() => { setView("list"); resetImport(); }}>
            <div style={S.logoIcon}>L</div>
            <div>
              <div style={S.logoTitle}>Loora Note</div>
              <div style={S.logoSub}>AI 표현 교정 노트</div>
            </div>
          </div>
          <button style={{...S.importBtn, ...(view==="import"?S.importBtnActive:{})}}
            onClick={() => { setView(view==="import"?"list":"import"); resetImport(); }}>
            {view==="import" ? "✕ 닫기" : "⬆ 가져오기"}
          </button>
        </div>
      </header>

      <main style={S.main}>

        {/* ── IMPORT VIEW ── */}
        {view === "import" && (
          <div style={S.importWrap} className="fade-in">
            <div style={S.importCard}>
              <div style={S.tabRow}>
                {[["text","📋 텍스트 붙여넣기"],["image","📸 스크린샷 업로드"]].map(([t,l])=>(
                  <button key={t} style={{...S.tab, ...(importTab===t?S.tabActive:{})}}
                    onClick={()=>{ setImportTab(t); setParseResult(null); setParseError(""); }}>
                    {l}
                  </button>
                ))}
              </div>

              {importTab === "text" && (
                <div>
                  <div style={S.importHint}>Loora 대화창 내용을 전체 복사해서 아래에 붙여넣으세요</div>
                  <textarea style={S.textarea} rows={9}
                    placeholder={"Loora: Great! Let me correct that. Instead of \"I am boring\" you should say \"I'm bored\"\nYou: Oh I see!\nLoora: Also, \"I want to eat something\" sounds more natural as \"I could really go for something to eat\"..."}
                    value={pasteText} onChange={e=>{ setPasteText(e.target.value); setParseResult(null); setParseError(""); }} />
                  <button style={{...S.analyzeBtn, ...((!pasteText.trim()||parsing)?S.analyzeBtnDisabled:{})}}
                    onClick={handleParseText} disabled={!pasteText.trim()||parsing}>
                    {parsing ? <><span style={S.spinner}/>분석 중...</> : "✨ AI로 표현 추출하기"}
                  </button>
                </div>
              )}

              {importTab === "image" && (
                <div>
                  <div style={S.importHint}>
                    📱 <strong style={{color:"#e2e8f0"}}>사용법:</strong> Loora 화면 스크린샷 →
                    갤러리 앱에서 해당 사진 길게 누르기 → <strong style={{color:"#3ecf8e"}}>복사</strong> →
                    아래 영역 길게 누르기 → <strong style={{color:"#3ecf8e"}}>붙여넣기</strong>
                  </div>
                  <div
                    contentEditable
                    suppressContentEditableWarning
                    style={S.pasteZone}
                    onPaste={e => {
                      e.preventDefault();
                      const items = e.clipboardData?.items;
                      if (!items) return;
                      for (const item of items) {
                        if (item.type.startsWith("image/")) {
                          const file = item.getAsFile();
                          if (file) { handleImageFile(file); return; }
                        }
                      }
                    }}
                    onInput={e => e.preventDefault()}
                  >
                    {imgPreview
                      ? <img src={imgPreview} alt="preview" style={S.imgPreview}/>
                      : <div style={{pointerEvents:"none"}}>
                          <div style={S.dropIcon}>📋</div>
                          <div style={S.dropText}>여기를 길게 눌러 이미지 붙여넣기</div>
                          <div style={S.dropSub}>스크린샷을 먼저 복사한 뒤 붙여넣으세요</div>
                        </div>}
                  </div>
                  {imgPreview && (
                    <button style={S.resetImgBtn} onClick={()=>{ setImgBase64(null); setImgPreview(null); setParseResult(null); }}>
                      ✕ 이미지 제거
                    </button>
                  )}
                  <button style={{...S.analyzeBtn, ...(!imgBase64||parsing?S.analyzeBtnDisabled:{})}}
                    onClick={handleParseImage} disabled={!imgBase64||parsing}>
                    {parsing ? <><span style={S.spinner}/>분석 중...</> : "✨ AI로 표현 추출하기"}
                  </button>
                </div>
              )}

              {parseError && <div style={S.errorBox}>{parseError}</div>}

              {/* RESULT PREVIEW */}
              {parseResult && (
                <div style={S.resultWrap} className="fade-in">
                  <div style={S.resultHeader}>
                    <span style={S.resultCount}>✅ {parseResult.length}개 추출 완료</span>
                    <button style={S.saveAllBtn} onClick={handleSaveAll}>전부 저장하기 →</button>
                  </div>
                  {parseResult.map((item,i) => (
                    <div key={i} style={S.resultCard}>
                      <div style={S.resultCatRow}>
                        <span style={{...S.catDot, background: CAT_COLOR[item.category]||"#94a3b8"}}/>
                        <span style={S.resultCat}>{item.category}</span>
                        <div style={S.resultTags}>
                          {(item.tags||[]).map(t=><span key={t} style={S.tagChip}>#{t}</span>)}
                        </div>
                      </div>
                      <div style={S.resultMy}>"{item.myExpression}"</div>
                      <div style={S.resultArrow}>↓ 더 자연스러운 표현</div>
                      <div style={S.resultNatural}>{item.naturalExpression}</div>
                      {item.context && <div style={S.resultContext}>{item.context}</div>}
                    </div>
                  ))}
                  <button style={S.saveAllBtnBottom} onClick={handleSaveAll}>
                    {parseResult.length}개 모두 저장하기 ✓
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── DETAIL VIEW ── */}
        {view === "detail" && selected && (
          <div style={S.detailWrap} className="fade-in">
            <button style={S.backBtn} onClick={()=>setView("list")}>← 목록</button>
            <div style={S.detailCard}>
              <div style={S.detailTop}>
                <span style={{...S.catBadge, background: CAT_COLOR[selected.category]||"#94a3b8"}}>
                  {selected.category}
                </span>
                <span style={S.detailDate}>{selected.date}</span>
              </div>
              <div style={S.detailLabel}>내가 말한 표현</div>
              <div style={S.detailMy}>"{selected.myExpression}"</div>
              <div style={S.detailBigArrow}>↓</div>
              <div style={S.detailLabel}>✨ Loora 추천 표현</div>
              <div style={S.detailNatural}>{selected.naturalExpression}</div>
              {selected.context && (
                <div style={S.detailCtx}><span style={{color:"#94a3b8"}}>상황: </span>{selected.context}</div>
              )}
              <div style={S.detailTagRow}>
                {(selected.tags||[]).map(t=><span key={t} style={S.tagChip}>#{t}</span>)}
              </div>
              <button style={S.deleteBtn} onClick={()=>handleDelete(selected.id)}>삭제하기</button>
            </div>
          </div>
        )}

        {/* ── LIST VIEW ── */}
        {view === "list" && (
          <div className="fade-in">
            {/* Stats bar */}
            <div style={S.statsBar}>
              <div style={S.statItem}>
                <span style={S.statNum}>{expressions.length}</span>
                <span style={S.statLabel}>총 표현</span>
              </div>
              <div style={S.statDivider}/>
              {CATEGORIES.slice(0,3).map(c => (
                <div key={c} style={S.statItem}>
                  <span style={{...S.statNum, color: CAT_COLOR[c]}}>
                    {expressions.filter(e=>e.category===c).length}
                  </span>
                  <span style={S.statLabel}>{c}</span>
                </div>
              ))}
            </div>

            {/* Search */}
            <div style={S.searchWrap}>
              <span style={S.searchIcon}>🔍</span>
              <input style={S.searchInput} placeholder="표현 검색..." value={search}
                onChange={e=>setSearch(e.target.value)}/>
            </div>

            {/* Category filter */}
            <div style={S.catFilterRow}>
              {["All",...CATEGORIES].map(c=>(
                <button key={c} style={{...S.catChip, ...(filterCat===c?{
                  background: c==="All"?"#f1f5f9": CAT_COLOR[c], color:"#0f172a", fontWeight:700,
                }:{})}} className="chip-hover" onClick={()=>setFilterCat(c)}>
                  {c==="All"?"전체":c}
                </button>
              ))}
            </div>

            {/* Empty state */}
            {expressions.length === 0 && (
              <div style={S.empty}>
                <div style={S.emptyIcon}>📘</div>
                <div style={S.emptyTitle}>아직 저장된 표현이 없어요</div>
                <div style={S.emptySub}>위의 <strong style={{color:"#3ecf8e"}}>⬆ 가져오기</strong> 버튼으로<br/>Loora 대화를 분석해보세요</div>
              </div>
            )}

            {/* Cards */}
            <div style={S.cardList}>
              {filtered.map(e => (
                <div key={e.id} style={S.card} className="card-hover"
                  onClick={()=>{ setSelectedId(e.id); setView("detail"); }}>
                  <div style={S.cardTop}>
                    <span style={{...S.catDot, background: CAT_COLOR[e.category]||"#94a3b8"}}/>
                    <span style={S.cardCat}>{e.category}</span>
                    <span style={S.cardDate}>{e.date}</span>
                  </div>
                  <div style={S.cardMy}>"{e.myExpression}"</div>
                  <div style={S.cardDownArrow}>↓</div>
                  <div style={S.cardNatural}>{e.naturalExpression}</div>
                  {(e.tags||[]).length > 0 && (
                    <div style={S.cardTagRow}>
                      {e.tags.map(t=><span key={t} style={S.tagChip}>#{t}</span>)}
                    </div>
                  )}
                </div>
              ))}
              {filtered.length===0 && expressions.length>0 && (
                <div style={{...S.empty, paddingTop:40}}>
                  <div style={S.emptySub}>검색 결과가 없어요</div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────
const S = {
  root: { fontFamily:"'DM Sans', sans-serif", background:"#0f172a", minHeight:"100vh", color:"#e2e8f0" },
  header: { background:"#0f172a", borderBottom:"1px solid #1e293b", position:"sticky", top:0, zIndex:20 },
  headerInner: { maxWidth:640, margin:"0 auto", padding:"14px 16px", display:"flex", alignItems:"center", justifyContent:"space-between" },
  logoWrap: { display:"flex", alignItems:"center", gap:10, cursor:"pointer" },
  logoIcon: { width:36, height:36, borderRadius:10, background:"linear-gradient(135deg,#3ecf8e,#06b6d4)", display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Syne',sans-serif", fontWeight:800, color:"#0f172a", fontSize:18 },
  logoTitle: { fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:16, color:"#f1f5f9" },
  logoSub: { fontSize:11, color:"#475569", marginTop:1 },
  importBtn: { background:"transparent", border:"1.5px solid #334155", color:"#94a3b8", borderRadius:20, padding:"7px 16px", fontSize:13, fontWeight:600, cursor:"pointer", transition:"all 0.2s" },
  importBtnActive: { background:"#1e293b", borderColor:"#475569", color:"#e2e8f0" },

  main: { maxWidth:640, margin:"0 auto", padding:"0 16px 60px" },

  // Import
  importWrap: { paddingTop:16 },
  importCard: { background:"#1e293b", borderRadius:16, padding:20, border:"1px solid #334155" },
  tabRow: { display:"flex", gap:8, marginBottom:16 },
  tab: { flex:1, padding:"9px 0", border:"1.5px solid #334155", borderRadius:10, background:"transparent", color:"#64748b", fontSize:13, fontWeight:600, cursor:"pointer" },
  tabActive: { background:"#0f172a", borderColor:"#3ecf8e", color:"#3ecf8e" },
  importHint: { fontSize:12, color:"#64748b", marginBottom:10, lineHeight:1.6 },
  textarea: { width:"100%", background:"#0f172a", border:"1.5px solid #334155", borderRadius:10, padding:"12px 14px", color:"#cbd5e1", fontSize:13, lineHeight:1.7, resize:"vertical", fontFamily:"'DM Sans',sans-serif" },
  analyzeBtn: { width:"100%", marginTop:12, padding:"13px", background:"linear-gradient(135deg,#3ecf8e,#06b6d4)", border:"none", borderRadius:12, color:"#0f172a", fontWeight:700, fontSize:14, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 },
  analyzeBtnDisabled: { opacity:0.4, cursor:"not-allowed" },
  spinner: { width:14, height:14, border:"2px solid #0f172a", borderTopColor:"transparent", borderRadius:"50%", display:"inline-block", animation:"spin 0.7s linear infinite" },

  dropZone: { border:"2px dashed #334155", borderRadius:12, padding:32, textAlign:"center", cursor:"pointer", background:"#0f172a", minHeight:160, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" },
  pasteZone: { border:"2px dashed #334155", borderRadius:12, padding:32, textAlign:"center", background:"#0f172a", minHeight:160, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", cursor:"text", WebkitUserSelect:"text", userSelect:"text" },
  resetImgBtn: { width:"100%", marginTop:8, padding:"8px", background:"transparent", border:"1px solid #334155", borderRadius:10, color:"#64748b", fontSize:12, fontWeight:600, cursor:"pointer" },
  dropIcon: { fontSize:36, marginBottom:8 },
  dropText: { color:"#94a3b8", fontWeight:600, fontSize:14, marginBottom:4 },
  dropSub: { color:"#475569", fontSize:12 },
  imgPreview: { maxWidth:"100%", maxHeight:240, borderRadius:8, objectFit:"contain" },

  errorBox: { marginTop:12, background:"rgba(224,123,123,0.1)", border:"1px solid rgba(224,123,123,0.3)", borderRadius:10, padding:"10px 14px", fontSize:13, color:"#e07b7b" },

  resultWrap: { marginTop:16, borderTop:"1px solid #334155", paddingTop:16 },
  resultHeader: { display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 },
  resultCount: { fontFamily:"'Syne',sans-serif", fontWeight:700, color:"#3ecf8e", fontSize:14 },
  saveAllBtn: { background:"#3ecf8e", color:"#0f172a", border:"none", borderRadius:10, padding:"7px 14px", fontWeight:700, fontSize:12, cursor:"pointer" },
  resultCard: { background:"#0f172a", borderRadius:12, padding:"14px 16px", marginBottom:10, border:"1px solid #334155" },
  resultCatRow: { display:"flex", alignItems:"center", gap:6, marginBottom:8 },
  resultCat: { fontSize:11, fontWeight:700, color:"#64748b", textTransform:"uppercase", flex:1 },
  resultTags: { display:"flex", gap:4 },
  resultMy: { fontSize:13, color:"#64748b", fontStyle:"italic", marginBottom:6 },
  resultArrow: { fontSize:11, color:"#3ecf8e", marginBottom:6, fontWeight:600 },
  resultNatural: { fontSize:15, fontWeight:600, color:"#f1f5f9", marginBottom:6, fontFamily:"'Syne',sans-serif" },
  resultContext: { fontSize:12, color:"#475569", lineHeight:1.5 },
  saveAllBtnBottom: { width:"100%", marginTop:4, padding:"13px", background:"#1e293b", border:"1.5px solid #3ecf8e", borderRadius:12, color:"#3ecf8e", fontWeight:700, fontSize:14, cursor:"pointer" },

  // Stats
  statsBar: { display:"flex", alignItems:"center", gap:4, padding:"14px 0 10px", overflowX:"auto" },
  statItem: { display:"flex", flexDirection:"column", alignItems:"center", padding:"0 12px", flexShrink:0 },
  statNum: { fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:20, color:"#f1f5f9" },
  statLabel: { fontSize:10, color:"#475569", fontWeight:600, textTransform:"uppercase", marginTop:1, whiteSpace:"nowrap" },
  statDivider: { width:1, height:32, background:"#1e293b", flexShrink:0, margin:"0 4px" },

  searchWrap: { position:"relative", marginBottom:10 },
  searchIcon: { position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", fontSize:14 },
  searchInput: { width:"100%", background:"#1e293b", border:"1.5px solid #334155", borderRadius:12, padding:"10px 12px 10px 36px", color:"#e2e8f0", fontSize:14, fontFamily:"'DM Sans',sans-serif" },

  catFilterRow: { display:"flex", gap:6, overflowX:"auto", paddingBottom:10 },
  catChip: { padding:"5px 12px", border:"1.5px solid #1e293b", borderRadius:20, background:"#1e293b", color:"#64748b", fontSize:12, fontWeight:600, cursor:"pointer", whiteSpace:"nowrap", transition:"all 0.15s" },

  // Cards
  cardList: { display:"flex", flexDirection:"column", gap:10, paddingTop:2 },
  card: { background:"#162032", borderRadius:14, padding:"14px 16px", cursor:"pointer", border:"1px solid #1e293b", transition:"all 0.15s" },
  cardTop: { display:"flex", alignItems:"center", gap:6, marginBottom:10 },
  catDot: { width:8, height:8, borderRadius:"50%", flexShrink:0 },
  cardCat: { fontSize:10, fontWeight:700, color:"#475569", textTransform:"uppercase", flex:1 },
  cardDate: { fontSize:10, color:"#334155" },
  cardMy: { fontSize:13, color:"#475569", fontStyle:"italic", marginBottom:5 },
  cardDownArrow: { fontSize:11, color:"#334155", marginBottom:5 },
  cardNatural: { fontSize:15, fontWeight:600, color:"#f1f5f9", fontFamily:"'Syne',sans-serif", marginBottom:8 },
  cardTagRow: { display:"flex", gap:4, flexWrap:"wrap" },
  tagChip: { fontSize:11, color:"#3ecf8e", background:"rgba(62,207,142,0.08)", borderRadius:8, padding:"2px 7px" },

  // Detail
  detailWrap: { paddingTop:14 },
  backBtn: { background:"none", border:"none", color:"#3ecf8e", fontWeight:700, fontSize:13, cursor:"pointer", padding:"0 0 14px" },
  detailCard: { background:"#1e293b", borderRadius:16, padding:20, border:"1px solid #334155" },
  detailTop: { display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 },
  catBadge: { borderRadius:20, padding:"4px 12px", fontSize:11, fontWeight:700, color:"#0f172a" },
  detailDate: { fontSize:12, color:"#475569" },
  detailLabel: { fontSize:11, fontWeight:700, color:"#475569", textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:8 },
  detailMy: { background:"#0f172a", borderRadius:10, padding:"12px 14px", fontSize:15, color:"#64748b", fontStyle:"italic", marginBottom:8 },
  detailBigArrow: { textAlign:"center", fontSize:22, color:"#3ecf8e", margin:"8px 0" },
  detailNatural: { background:"rgba(62,207,142,0.06)", border:"1.5px solid rgba(62,207,142,0.2)", borderRadius:12, padding:"14px 16px", fontSize:18, fontWeight:700, color:"#f1f5f9", fontFamily:"'Syne',sans-serif", lineHeight:1.5, marginBottom:12 },
  detailCtx: { background:"#0f172a", borderRadius:10, padding:"10px 14px", fontSize:13, color:"#64748b", marginBottom:12 },
  detailTagRow: { display:"flex", gap:6, flexWrap:"wrap", marginBottom:20 },
  deleteBtn: { width:"100%", background:"transparent", border:"1.5px solid #e07b7b", color:"#e07b7b", borderRadius:12, padding:12, fontWeight:700, fontSize:14, cursor:"pointer" },

  // Empty
  empty: { textAlign:"center", padding:"60px 20px" },
  emptyIcon: { fontSize:48, marginBottom:12 },
  emptyTitle: { fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:16, color:"#334155", marginBottom:8 },
  emptySub: { fontSize:13, color:"#475569", lineHeight:1.8 },
};
