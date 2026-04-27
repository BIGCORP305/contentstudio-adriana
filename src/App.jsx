import { useState, useEffect, useMemo } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from "recharts";

// ── SUPABASE CONFIG ───────────────────────────────────────────────────────────
// ── STORAGE (híbrido: window.storage en artifact, Supabase en Netlify) ────────
const SB_URL = "https://ruofkydfjyajeueadudx.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ1b2ZreWRmanlhamV1ZWFkdWR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzg1MzIsImV4cCI6MjA5MjgxNDUzMn0.Lu9PS2y56X04ltGGBvaenOMLDAi3SbKAD_SarjPlcrY";

// Detectar si estamos en Netlify (dominio propio) o en artifact de Claude
const IS_NETLIFY = typeof window !== "undefined" && !window.location.hostname.includes("claude.ai") && window.location.hostname !== "localhost";

const db = {
  async loadPosts() {
    if (IS_NETLIFY) {
      try {
        const r = await fetch(`${SB_URL}/rest/v1/cs_posts?order=created_at.asc`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
        const data = await r.json();
        return data.map(rowToPost);
      } catch { return []; }
    } else {
      try { const r = await window.storage.get("cs5-posts"); return r ? JSON.parse(r.value) : []; } catch { return []; }
    }
  },
  async savePosts(posts) {
    if (IS_NETLIFY) {
      // handled individually
    } else {
      try { await window.storage.set("cs5-posts", JSON.stringify(posts)); } catch {}
    }
  },
  async upsertPost(post) {
    if (IS_NETLIFY) {
      try { await fetch(`${SB_URL}/rest/v1/cs_posts`, { method:"POST", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"resolution=merge-duplicates" }, body:JSON.stringify(postToRow(post)) }); } catch {}
    }
  },
  async deletePost(id) {
    if (IS_NETLIFY) {
      try { await fetch(`${SB_URL}/rest/v1/cs_posts?id=eq.${id}`, { method:"DELETE", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}` } }); } catch {}
    }
  },
  async loadIdeas() {
    if (IS_NETLIFY) {
      try { const r = await fetch(`${SB_URL}/rest/v1/cs_ideas?order=created_at.desc`, { headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}` } }); const data=await r.json(); return data.map(r=>({id:r.id,platform:r.platform,content:r.content,createdAt:r.created_at})); } catch { return []; }
    } else {
      try { const r = await window.storage.get("cs5-ideas"); return r ? JSON.parse(r.value) : []; } catch { return []; }
    }
  },
  async saveIdeas(ideas) {
    if (!IS_NETLIFY) { try { await window.storage.set("cs5-ideas", JSON.stringify(ideas)); } catch {} }
  },
  async upsertIdea(idea) {
    if (IS_NETLIFY) { try { await fetch(`${SB_URL}/rest/v1/cs_ideas`, { method:"POST", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"resolution=merge-duplicates" }, body:JSON.stringify({id:idea.id,platform:idea.platform,content:idea.content,created_at:idea.createdAt}) }); } catch {} }
  },
  async deleteIdea(id) {
    if (IS_NETLIFY) { try { await fetch(`${SB_URL}/rest/v1/cs_ideas?id=eq.${id}`, { method:"DELETE", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}` } }); } catch {} }
  },
  async loadMetrics() {
    if (IS_NETLIFY) {
      try { const r = await fetch(`${SB_URL}/rest/v1/cs_metrics`, { headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}` } }); const data=await r.json(); const mx={}; data.forEach(row=>{mx[row.week_key]=row.data;}); return mx; } catch { return {}; }
    } else {
      try { const r = await window.storage.get("cs5-metrics"); return r ? JSON.parse(r.value) : {}; } catch { return {}; }
    }
  },
  async saveMetrics(metrics) {
    if (!IS_NETLIFY) { try { await window.storage.set("cs5-metrics", JSON.stringify(metrics)); } catch {} }
  },
  async upsertMetric(weekKey, data) {
    if (IS_NETLIFY) { try { await fetch(`${SB_URL}/rest/v1/cs_metrics`, { method:"POST", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"resolution=merge-duplicates" }, body:JSON.stringify({week_key:weekKey,data,updated_at:new Date().toISOString()}) }); } catch {} }
  },
  async loadConfig(key) {
    if (IS_NETLIFY) {
      try { const r = await fetch(`${SB_URL}/rest/v1/cs_config?key=eq.${key}`, { headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}` } }); const data=await r.json(); return data?.[0]?.data||null; } catch { return null; }
    } else {
      try { const r = await window.storage.get(`cs5-${key}`); return r ? JSON.parse(r.value) : null; } catch { return null; }
    }
  },
  async saveConfig(key, data) {
    if (IS_NETLIFY) { try { await fetch(`${SB_URL}/rest/v1/cs_config`, { method:"POST", headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"resolution=merge-duplicates" }, body:JSON.stringify({key,data,updated_at:new Date().toISOString()}) }); } catch {} }
    else { try { await window.storage.set(`cs5-${key}`, JSON.stringify(data)); } catch {} }
  },
};

// Post helpers: camelCase JS <-> snake_case SQL
const postToRow = p => ({
  id: p.id, platform: p.platform, title: p.title || "",
  content: p.content || "", status: p.status || "borrador",
  scheduled_date: p.scheduledDate || "", scheduled_time: p.scheduledTime || "",
  hashtags: p.hashtags || "", notes: p.notes || "",
  created_at: p.createdAt || new Date().toISOString(),
});
const rowToPost = r => ({
  id: r.id, platform: r.platform, title: r.title, content: r.content,
  status: r.status, scheduledDate: r.scheduled_date, scheduledTime: r.scheduled_time,
  hashtags: r.hashtags, notes: r.notes, createdAt: r.created_at,
});

// ── CONSTANTS ─────────────────────────────────────────────────────────────────
const PLATFORMS = {
  blog:      { name:"Blog",      icon:"B",  color:"#6D28D9", bg:"rgba(109,40,217,0.08)",  goalDefault:2 },
  linkedin:  { name:"LinkedIn",  icon:"in", color:"#1D4ED8", bg:"rgba(29,78,216,0.08)",   goalDefault:5 },
  instagram: { name:"Instagram", icon:"IG", color:"#BE185D", bg:"rgba(190,24,93,0.08)",   goalDefault:7 },
  x:         { name:"X",         icon:"X",  color:"#1F2937", bg:"rgba(31,41,55,0.07)",    goalDefault:7 },
  medium:    { name:"Medium",    icon:"M",  color:"#047857", bg:"rgba(4,120,87,0.08)",    goalDefault:2 },
};
const STATUSES = [
  { key:"idea",         label:"Idea",         color:"#6B7280", bg:"rgba(107,114,128,0.1)" },
  { key:"borrador",     label:"Borrador",     color:"#B45309", bg:"rgba(180,83,9,0.1)"    },
  { key:"falta_imagen", label:"Falta imagen", color:"#9333EA", bg:"rgba(147,51,234,0.1)"  },
  { key:"programado",   label:"Programado",   color:"#1D4ED8", bg:"rgba(29,78,216,0.1)"   },
  { key:"publicado",    label:"Publicado",    color:"#047857", bg:"rgba(4,120,87,0.1)"    },
];
const BEST_TIMES = {
  blog:["Mie 9am","Sab 9am"], linkedin:["Lun 8am","Jue 8am"],
  instagram:["12pm","6pm"], x:["8-10am","6-9pm"], medium:["Lun 8am"],
};
const MONTHS_ES    = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const MONTHS_SHORT = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
const DAYS_ES      = ["Dom","Lun","Mar","Mie","Jue","Vie","Sab"];
const AI_CTX = "Eres el asistente de contenido de Adriana Rivas, COO de BIGWISE Corp, autora del libro 'How to Implement Self-Service Without Failing' (Amazon #1 Hot New Release, Gold Stevie Award Thought Leader of the Year 2026), Global Ambassador de WomenTech Network. Experta en retail tech, ERP y liderazgo femenino. Blog: adrianarivas.tech. Escribe en espanol, voz directa, profesional y cercana.";
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

// Publication schedule rules
const SCHEDULE_RULES = [
  { day:1, platform:"linkedin",  type:"Articulo",    freq:"odd_weeks"  },
  { day:1, platform:"medium",    type:"Articulo",    freq:"even_weeks" },
  { day:2, platform:"instagram", type:"Post",        freq:"weekly"     },
  { day:3, platform:"blog",      type:"Articulo",    freq:"weekly"     },
  { day:4, platform:"linkedin",  type:"Post corto",  freq:"weekly"     },
  { day:4, platform:"x",         type:"Amplificacion",freq:"weekly"    },
  { day:5, platform:"instagram", type:"Post",        freq:"weekly"     },
  { day:6, platform:"blog",      type:"Articulo",    freq:"weekly"     },
  { day:6, platform:"x",         type:"Amplificacion",freq:"weekly"    },
  { day:0, platform:"instagram", type:"Post",        freq:"weekly"     },
];

async function callAI(prompt) {
  const r = await fetch("/api/ai", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, messages:[{role:"user",content:prompt}] }),
  });
  const d = await r.json();
  return d.content?.find(b=>b.type==="text")?.text || "";
}

// ── CSS ───────────────────────────────────────────────────────────────────────
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600;9..40,700&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --bg:#F9F8F6;--s1:#FFFFFF;--s2:#F4F3F0;--s3:#ECEAE5;
  --b:#E4E2DC;--b2:#C8C5BC;
  --acc:#5E3A87;--al:#4A2C6E;--ad:#F0EBF8;
  --tx:#1A1720;--tm:#6B6477;--td:#A09AA8;
}
html,body{background:#F9F8F6 !important;color:#1A1720 !important;}
body{font-family:'DM Sans',sans-serif;overflow:hidden}
.app{display:flex;height:100vh;overflow:hidden;background:#F9F8F6 !important}
.sb{width:210px;min-width:210px;background:#FFFFFF !important;border-right:1px solid #E4E2DC;display:flex;flex-direction:column;box-shadow:2px 0 12px rgba(0,0,0,0.04)}
.sb-logo{padding:18px 14px 15px;border-bottom:1px solid #E4E2DC}
.sb-name{font-family:'Cormorant Garamond',serif;font-size:19px;color:var(--acc);font-weight:600}
.sb-by{font-size:9px;color:var(--td);letter-spacing:2.5px;text-transform:uppercase;margin-top:4px;font-weight:500}
.sb-nav{padding:10px 7px;display:flex;flex-direction:column;gap:2px}
.nb{display:flex;align-items:center;gap:9px;width:100%;padding:9px 10px;border:none;background:none;border-radius:8px;cursor:pointer;color:var(--tm);font-size:13px;font-weight:500;font-family:inherit;text-align:left;transition:all 0.15s}
.nb:hover{background:var(--s2);color:var(--tx)} .nb.active{background:var(--ad);color:var(--acc);font-weight:700}
.nb-icon{font-size:13px;width:18px;text-align:center}
.nb-badge{margin-left:auto;background:var(--s2);color:var(--tm);font-size:10px;font-weight:700;padding:1px 6px;border-radius:10px;border:1px solid var(--b)}
.new-btn{margin:8px 7px 0;display:flex;align-items:center;justify-content:center;gap:7px;width:calc(100% - 14px);padding:10px;border:none;background:var(--acc);color:white;border-radius:9px;cursor:pointer;font-size:13px;font-weight:700;font-family:inherit;transition:all 0.15s}
.new-btn:hover{background:var(--al);transform:translateY(-1px);box-shadow:0 4px 14px rgba(94,58,135,0.3)}
.main{flex:1;overflow-y:auto;background:#F9F8F6 !important;scrollbar-width:thin;scrollbar-color:var(--b) transparent}
.main::-webkit-scrollbar{width:4px} .main::-webkit-scrollbar-thumb{background:var(--b2);border-radius:2px}
.inner{padding:0 28px 40px;max-width:1100px}
.ph{padding:24px 0 0;display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:20px}
.ph-title{font-family:'Cormorant Garamond',serif;font-size:30px;letter-spacing:-.5px;font-weight:600}
.ph-sub{font-size:12px;color:var(--td);margin-top:4px}
.btn{display:inline-flex;align-items:center;gap:5px;padding:9px 18px;border-radius:9px;font-size:13px;font-weight:600;cursor:pointer;transition:all 0.15s;border:none;font-family:inherit}
.btn-p{background:var(--acc);color:white} .btn-p:hover{background:var(--al);transform:translateY(-1px);box-shadow:0 4px 14px rgba(94,58,135,0.25)}
.btn-g{background:white;color:var(--tm);border:1px solid var(--b)} .btn-g:hover{color:var(--tx);border-color:var(--acc);background:var(--ad)}
.btn-d{background:rgba(239,68,68,0.06);color:#DC2626;border:1px solid rgba(220,38,38,0.2)} .btn-d:hover{background:rgba(239,68,68,0.12)}
.btn-sm{padding:6px 12px;font-size:12px;border-radius:7px} .btn-xs{padding:4px 10px;font-size:11px;border-radius:6px} .btn-icon{padding:8px 10px;font-size:14px;border-radius:8px}
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
.sc{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:18px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.05)}
.sc-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.8px;color:var(--td);margin-bottom:8px}
.sc-value{font-family:'Cormorant Garamond',serif;font-size:42px;line-height:1;letter-spacing:-1px;font-weight:600}
.sc-sub{font-size:11px;color:var(--tm);margin-top:6px}
.sc-bar{height:2px;background:var(--b);border-radius:1px;margin-top:14px;overflow:hidden}
.sc-bar-fill{height:100%;border-radius:1px;transition:width 1s ease}
.row2{display:grid;grid-template-columns:1.6fr 1fr;gap:14px;margin-bottom:14px}
.row22{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
.ccard{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:18px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.05)}
.ctitle{font-size:10px;font-weight:700;color:var(--td);text-transform:uppercase;letter-spacing:1.8px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between}
.plat-br{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.plat-br-name{font-size:12px;font-weight:600;width:68px;flex-shrink:0}
.plat-br-track{flex:1;height:5px;background:var(--s2);border-radius:3px;overflow:hidden}
.plat-br-fill{height:100%;border-radius:3px;transition:width 1s ease}
.plat-br-num{font-size:11px;font-weight:800;width:18px;text-align:right;flex-shrink:0}
.up-list{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto}
.up-item{display:flex;align-items:center;gap:9px;padding:8px 9px;background:#F4F3F0 !important;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:all 0.15s}
.up-item:hover{background:white !important;border-color:var(--b)}
.up-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.up-info{flex:1;min-width:0}
.up-title{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.up-meta{font-size:10px;color:var(--tm);margin-top:1px}
.up-date{font-size:10px;font-weight:700;color:var(--td);text-align:right;flex-shrink:0}
.cov-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
.cov-cell{background:#F4F3F0 !important;border:1px solid #E4E2DC;border-radius:11px;padding:12px 8px;text-align:center}
.cov-cell.ok{background:#F0FDF4 !important;border-color:rgba(4,120,87,0.25)}
.cov-name{font-size:9px;font-weight:700;color:var(--tm);margin-bottom:3px;text-transform:uppercase;letter-spacing:.5px}
.cov-val{font-family:'Cormorant Garamond',serif;font-size:26px;font-weight:600;line-height:1.1}
.cov-goal{font-size:9px;color:var(--td);margin-top:3px}
.cov-bar{margin-top:6px;height:3px;background:var(--b);border-radius:2px;overflow:hidden}
.cov-bar-fill{height:100%;border-radius:2px;transition:width 1s ease}
.cal-nav{display:flex;align-items:center;gap:10px;margin-bottom:16px}
.cal-month{font-family:'Cormorant Garamond',serif;font-size:22px;min-width:185px;font-weight:600}
.cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cal-dname{text-align:center;font-size:9px;font-weight:700;color:var(--td);text-transform:uppercase;letter-spacing:1.5px;padding:6px 0 10px}
.cal-cell{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:10px;min-height:82px;padding:9px 7px 7px;cursor:pointer;transition:all 0.15s}
.cal-cell:hover{border-color:var(--acc);box-shadow:0 2px 8px rgba(94,58,135,0.1)}
.cal-cell.today{border-color:var(--acc);background:var(--ad) !important}
.cal-cell.empty{background:transparent !important;border-color:transparent;cursor:default;pointer-events:none}
.cal-cell.expected{border:1.5px dashed var(--b2)}
.cal-num{font-size:11px;font-weight:700;color:var(--tm);margin-bottom:5px}
.cal-cell.today .cal-num{color:var(--acc)}
.day-pop{position:fixed;z-index:200;background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:16px;min-width:215px;box-shadow:0 12px 40px rgba(0,0,0,0.12)}
.dp-title{font-family:'Cormorant Garamond',serif;font-size:16px;font-weight:600;color:var(--acc);margin-bottom:10px}
.dp-item{padding:9px 10px;background:#F4F3F0 !important;border-radius:8px;margin-bottom:5px;cursor:pointer;border:1px solid transparent;transition:all 0.15s}
.dp-item:hover{background:white !important;border-color:var(--b)}
.dp-item-title{font-size:12px;font-weight:600}
.dp-item-meta{font-size:10px;color:var(--tm);margin-top:2px}
.filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:18px}
.fc{padding:6px 13px;border-radius:20px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid var(--b);background:white;color:var(--tm);transition:all 0.15s}
.fc.active{border-color:var(--acc);color:var(--acc);background:var(--ad)}
.pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:12px}
.pcard{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:16px;cursor:pointer;transition:all 0.2s;box-shadow:0 1px 4px rgba(0,0,0,0.04)}
.pcard:hover{border-color:var(--acc);transform:translateY(-2px);box-shadow:0 8px 24px rgba(94,58,135,0.12)}
.pcard-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.pbadge{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:800}
.sbadge{padding:3px 8px;border-radius:20px;font-size:10px;font-weight:700}
.pcard-title{font-family:'Cormorant Garamond',serif;font-size:17px;font-weight:600;line-height:1.3;margin-bottom:6px}
.pcard-body{font-size:12px;color:var(--tm);line-height:1.55;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pcard-date{font-size:10px;color:var(--td);margin-top:10px}
.cap-box{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:16px;margin-bottom:20px;transition:all 0.15s;box-shadow:0 1px 4px rgba(0,0,0,0.04)}
.cap-box:focus-within{border-color:var(--acc);box-shadow:0 0 0 3px rgba(94,58,135,0.08)}
.cap-ta{width:100%;background:transparent;border:none;color:var(--tx);font-family:inherit;font-size:14px;resize:none;outline:none;min-height:50px;line-height:1.7}
.cap-ta::placeholder{color:var(--td)}
.cap-footer{display:flex;align-items:center;justify-content:space-between;border-top:1px solid #E4E2DC;padding-top:12px;margin-top:12px;flex-wrap:wrap;gap:8px}
.igrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.icard{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:12px;padding:14px;transition:all 0.15s;box-shadow:0 1px 4px rgba(0,0,0,0.04)}
.icard:hover{border-color:var(--acc);box-shadow:0 4px 14px rgba(94,58,135,0.1)}
.icard-text{font-size:13px;line-height:1.6;color:var(--tx);margin:8px 0 10px}
.icard-foot{display:flex;align-items:center;justify-content:space-between}
.icard-date{font-size:10px;color:var(--td)} .icard-acts{display:flex;gap:4px}
.set-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.scard{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:20px;box-shadow:0 1px 4px rgba(0,0,0,0.04)}
.scard-full{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:14px;padding:20px;grid-column:1/-1;box-shadow:0 1px 4px rgba(0,0,0,0.04)}
.stitle{font-family:'Cormorant Garamond',serif;font-size:19px;font-weight:600;color:var(--tx);margin-bottom:16px}
.goal-row{display:flex;align-items:center;gap:10px;margin-bottom:9px;padding:9px 12px;background:#F4F3F0 !important;border-radius:9px}
.goal-input{width:48px;background:white;border:1px solid var(--b);border-radius:7px;padding:5px 7px;color:var(--tx);font-family:inherit;font-size:14px;font-weight:700;text-align:center;outline:none}
.goal-input:focus{border-color:var(--acc)}
.integ-row{display:flex;align-items:center;gap:10px;padding:11px 13px;background:#F4F3F0 !important;border-radius:10px;margin-bottom:8px;border:1px solid #E4E2DC}
.integ-icon-box{font-size:12px;font-weight:800;width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.integ-info{flex:1} .integ-name{font-size:13px;font-weight:600} .integ-note{font-size:10px;color:var(--tm);margin-top:2px}
.badge-ok{background:#F0FDF4;color:#047857;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;border:1px solid rgba(4,120,87,0.2)}
.badge-pend{background:#FFFBEB;color:#B45309;padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;border:1px solid rgba(180,83,9,0.2)}
.badge-man{background:var(--s2);color:var(--tm);padding:3px 9px;border-radius:20px;font-size:10px;font-weight:700;border:1px solid var(--b)}
.ext-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.ext-card{background:#F4F3F0 !important;border:1px solid #E4E2DC;border-radius:11px;padding:14px}
.tip-box{background:var(--ad);border:1px solid rgba(94,58,135,0.2);border-radius:10px;padding:12px 14px;font-size:11px;color:var(--al);line-height:1.7;margin-bottom:16px}
.pg2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.overlay{position:fixed;inset:0;background:rgba(20,15,30,0.5);backdrop-filter:blur(6px);z-index:100;display:flex;align-items:center;justify-content:center;padding:16px}
.editor{background:#FFFFFF !important;border:1px solid #E4E2DC;border-radius:18px;width:100%;max-width:650px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.15)}
.ed-head{padding:18px 22px;border-bottom:1px solid #E4E2DC;display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
.ed-head-title{font-family:'Cormorant Garamond',serif;font-size:22px;font-weight:600}
.ed-body{padding:18px 22px;overflow-y:auto;display:flex;flex-direction:column;gap:13px;scrollbar-width:thin;scrollbar-color:var(--b) transparent}
.ed-foot{padding:14px 22px;border-top:1px solid #E4E2DC;display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-shrink:0}
.field{display:flex;flex-direction:column;gap:5px}
.flabel{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:var(--td)}
.finput{background:#F4F3F0 !important;border:1px solid #E4E2DC;border-radius:9px;padding:10px 13px;color:var(--tx);font-family:inherit;font-size:13px;outline:none;transition:all 0.15s;width:100%}
.finput:focus{border-color:var(--acc);background:#FFFFFF !important;box-shadow:0 0 0 3px rgba(94,58,135,0.08)}
.finput::placeholder{color:var(--td)}
.fta{min-height:100px;resize:vertical;line-height:1.6} .frow{display:grid;grid-template-columns:1fr 1fr;gap:11px}
.plat-sel{display:flex;flex-wrap:wrap;gap:6px}
.psb{display:flex;align-items:center;gap:5px;padding:7px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;border:1.5px solid var(--b);background:#F4F3F0 !important;color:var(--tm);font-family:inherit;transition:all 0.15s}
.psb.sel{color:white}
.stat-sel{display:flex;gap:6px;flex-wrap:wrap}
.ssb{padding:7px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;border:1.5px solid var(--b);background:#F4F3F0 !important;color:var(--tm);font-family:inherit;transition:all 0.15s}
.ssb.sel{color:white}
.bt-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.bt-label{font-size:10px;color:var(--tm);font-weight:600}
.bt-chip{padding:3px 8px;border-radius:5px;font-size:10px;font-weight:700;background:var(--ad);color:var(--acc)}
.close-btn{background:none;border:none;color:var(--td);font-size:20px;cursor:pointer;padding:2px 6px;border-radius:6px;line-height:1;transition:color 0.15s}
.close-btn:hover{color:var(--tx)}
.ai-panel{background:var(--ad) !important;border:1px solid rgba(94,58,135,0.2);border-radius:12px;padding:14px}
.ai-title{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:2px;color:var(--acc);margin-bottom:10px}
.ai-input{background:#FFFFFF !important;border:1px solid var(--b);border-radius:7px;padding:8px 11px;color:var(--tx);font-family:inherit;font-size:12px;width:100%;margin-bottom:9px;outline:none}
.ai-input:focus{border-color:var(--acc)}
.ai-btns{display:flex;gap:6px;flex-wrap:wrap}
.ai-btn{padding:6px 12px;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid rgba(94,58,135,0.25);background:white;color:var(--acc);font-family:inherit;transition:all 0.15s;display:flex;align-items:center;gap:4px}
.ai-btn:hover{background:var(--acc);color:white;border-color:var(--acc)} .ai-btn:disabled{opacity:.45;cursor:not-allowed}
.ai-resp{margin-top:12px;padding:13px;background:#FFFFFF !important;border-radius:9px;border:1px solid #E4E2DC;font-size:12px;line-height:1.7;color:var(--tx);white-space:pre-wrap;max-height:180px;overflow-y:auto}
.ai-loading{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--tm);margin-top:10px}
.spin{width:13px;height:13px;border:2px solid var(--b);border-top-color:var(--acc);border-radius:50%;animation:spin 0.65s linear infinite;flex-shrink:0}
.empty{text-align:center;padding:60px 20px;color:var(--tm)}
.empty-icon{font-size:40px;margin-bottom:12px} .empty-text{font-size:14px;line-height:1.6}
.fade-in{animation:fadeIn 0.2s ease}
.loading-screen{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#F9F8F6;gap:16px}
.loading-title{font-family:'Cormorant Garamond',serif;font-size:28px;color:var(--acc);font-weight:600}
.loading-sub{font-size:13px;color:var(--tm)}
.sb-dot{width:10px;height:10px;border-radius:50%;background:var(--acc);animation:pulse 1.4s ease-in-out infinite}
.recharts-default-tooltip{background:white !important;border:1px solid #E4E2DC !important;border-radius:10px !important;font-family:'DM Sans',sans-serif !important;font-size:12px !important;box-shadow:0 4px 14px rgba(0,0,0,0.08) !important}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.8)}}
`;

function injectStyles() {
  ["cs-styles","cs-s2","cs3-styles","cs4-styles","cs5-styles"].forEach(id => { const el=document.getElementById(id); if(el)el.remove(); });
  const el = document.createElement("style"); el.id="cs5-styles"; el.textContent=CSS;
  document.head.appendChild(el);
  document.body.style.cssText="background:#F9F8F6 !important;color:#1A1720;font-family:'DM Sans',sans-serif;overflow:hidden;margin:0;padding:0";
  document.documentElement.style.background="#F9F8F6";
}

// ── SIDEBAR ───────────────────────────────────────────────────────────────────
function Sidebar({ view, setView, pf, setPf, onNew, postCount, ideaCount, alertCount }) {
  const navItems = [
    { key:"dashboard",  icon:"D", label:"Dashboard",   badge:alertCount, badgeRed:true },
    { key:"calendar",   icon:"C", label:"Calendario" },
    { key:"posts",      icon:"P", label:"Posts",       badge:postCount },
    { key:"ideas",      icon:"I", label:"Ideas Bank",  badge:ideaCount },
    { key:"metrics",    icon:"M", label:"Metricas" },
    { key:"estrategia", icon:"E", label:"Estrategia" },
    { key:"settings",   icon:"S", label:"Config" },
  ];
  const allPlatforms = [
    { key:"all", name:"Todas", color:"#5E3A87", bg:"#F0EBF8", dot:null },
    ...Object.entries(PLATFORMS).map(([k,p])=>({ key:k, name:p.name, color:p.color, bg:p.bg, dot:p.color })),
  ];
  return (
    <div className="sb">
      <div className="sb-logo">
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div className="sb-name">ContentStudio</div>
          {alertCount>0 && <div style={{background:"#DC2626",color:"white",borderRadius:"50%",width:18,height:18,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:800}}>{alertCount}</div>}
        </div>
        <div className="sb-by">Adriana Rivas tech</div>
      </div>
      <div className="sb-nav">
        {navItems.map(n=>(
          <button key={n.key} className={"nb"+(view===n.key?" active":"")} onClick={()=>setView(n.key)}>
            <span className="nb-icon">{n.icon}</span>{n.label}
            {n.badge>0 && <span className="nb-badge" style={n.badgeRed?{background:"#FEE2E2",color:"#DC2626",border:"1px solid #FCA5A5"}:{}}>{n.badge}</span>}
          </button>
        ))}
        <button className="new-btn" style={{marginTop:10}} onClick={onNew}>+ Nuevo post</button>
      </div>
      <div style={{padding:"14px 8px 12px",borderTop:"1px solid #E4E2DC"}}>
        <div style={{fontSize:9,color:"#A09AA8",letterSpacing:"2.5px",textTransform:"uppercase",padding:"0 10px",marginBottom:6,fontWeight:600}}>Plataformas</div>
        {allPlatforms.map(p=>{
          const active=pf===p.key;
          return (
            <button key={p.key} onClick={()=>setPf(p.key)} style={{display:"flex",alignItems:"center",gap:9,width:"100%",padding:"8px 10px",border:"none",borderRadius:8,cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:active?600:400,background:active?p.bg:"transparent",color:active?p.color:"#6B6477",transition:"all 0.15s"}}>
              <span style={{width:8,height:8,borderRadius:"50%",background:p.dot||(active?p.color:"#C8C5BC"),flexShrink:0,display:"inline-block"}}/>
              {p.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── DASHBOARD ─────────────────────────────────────────────────────────────────
function Dashboard({ posts, ideas, goals, pf, onEdit, onNew }) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0,10);
  const thisMonth = now.toISOString().slice(0,7);
  const tomorrowStr = new Date(now.getTime()+86400000).toISOString().slice(0,10);
  const in2DaysStr = new Date(now.getTime()+2*86400000).toISOString().slice(0,10);
  const next7Str = new Date(now.getTime()+7*86400000).toISOString().slice(0,10);

  // Weekly checklist
  const weekStart = new Date(now); weekStart.setDate(now.getDate()-now.getDay());
  const weekChecklist = useMemo(()=>{
    const items = [];
    const weekNum = Math.ceil((now.getDate()-now.getDay())/7);
    const isOdd = weekNum%2!==0;
    SCHEDULE_RULES.forEach(rule=>{
      const skip = (rule.freq==="odd_weeks"&&!isOdd)||(rule.freq==="even_weeks"&&isOdd);
      if(skip) return;
      const dayDate = new Date(weekStart); dayDate.setDate(weekStart.getDate()+rule.day);
      const ds = dayDate.toISOString().slice(0,10);
      const hasPost = posts.some(p=>p.platform===rule.platform&&p.scheduledDate===ds&&p.status!=="idea");
      items.push({ ...rule, date:ds, dayName:DAYS_ES[rule.day], hasPost, isPast:ds<todayStr });
    });
    return items;
  },[posts]);

  // Alerts
  const alerts = [];
  const todayPosts = posts.filter(p=>p.scheduledDate===todayStr&&p.status==="programado");
  if(todayPosts.length>0) alerts.push({ color:"#047857",bg:"#F0FDF4",border:"rgba(4,120,87,0.2)",icon:"📅", title:`Publicas hoy: ${todayPosts.length} post${todayPosts.length>1?"s":""}`, items:todayPosts.map(p=>`${PLATFORMS[p.platform]?.name}: ${p.title||"Sin titulo"}`) });
  const urgentDrafts = posts.filter(p=>(p.scheduledDate===todayStr||p.scheduledDate===tomorrowStr)&&(p.status==="borrador"||p.status==="idea"));
  if(urgentDrafts.length>0) alerts.push({ color:"#B45309",bg:"#FFFBEB",border:"rgba(180,83,9,0.2)",icon:"⚠️", title:`${urgentDrafts.length} borrador${urgentDrafts.length>1?"es":""} sin programar — publicas pronto`, items:urgentDrafts.map(p=>`${PLATFORMS[p.platform]?.name} (${p.scheduledDate}): ${p.title||"Sin titulo"}`) });
  const missingImg = posts.filter(p=>p.scheduledDate>=todayStr&&p.scheduledDate<=in2DaysStr&&p.status==="falta_imagen");
  if(missingImg.length>0) alerts.push({ color:"#9333EA",bg:"#FAF5FF",border:"rgba(147,51,234,0.2)",icon:"🖼️", title:`Falta imagen en ${missingImg.length} post${missingImg.length>1?"s":""} proximos`, items:missingImg.map(p=>`${PLATFORMS[p.platform]?.name}: ${p.title||"Sin titulo"}`) });

  const stats = useMemo(()=>({
    total:posts.length,
    pubMonth:posts.filter(p=>p.status==="publicado"&&p.scheduledDate?.startsWith(thisMonth)).length,
    pubTotal:posts.filter(p=>p.status==="publicado").length,
    sched:posts.filter(p=>p.status==="programado").length,
  }),[posts,thisMonth]);

  const byPlatform = useMemo(()=>Object.entries(PLATFORMS).map(([k,p])=>({ key:k,name:p.name,color:p.color, total:posts.filter(x=>x.platform===k).length })).sort((a,b)=>b.total-a.total),[posts]);
  const maxP = Math.max(...byPlatform.map(p=>p.total),1);

  const trend = useMemo(()=>{
    const arr=[];
    for(let i=5;i>=0;i--){
      const d=new Date(now.getFullYear(),now.getMonth()-i,1);
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
      arr.push({ label:MONTHS_SHORT[d.getMonth()], pub:posts.filter(p=>p.scheduledDate?.startsWith(key)&&p.status==="publicado").length, prog:posts.filter(p=>p.scheduledDate?.startsWith(key)&&p.status==="programado").length });
    }
    return arr;
  },[posts]);

  const byStatus = useMemo(()=>STATUSES.map(s=>({ name:s.label,value:posts.filter(p=>p.status===s.key).length,color:s.color })).filter(s=>s.value>0),[posts]);
  const upcoming = useMemo(()=>posts.filter(p=>p.scheduledDate>=todayStr&&p.scheduledDate<=next7Str).sort((a,b)=>a.scheduledDate.localeCompare(b.scheduledDate)).slice(0,8),[posts]);

  const wsStr=weekStart.toISOString().slice(0,10);
  const weStr=new Date(weekStart.getTime()+6*86400000).toISOString().slice(0,10);
  const coverage = useMemo(()=>Object.entries(PLATFORMS).map(([k,p])=>({ key:k,...p, count:posts.filter(x=>x.platform===k&&x.scheduledDate>=wsStr&&x.scheduledDate<=weStr).length, goal:goals[k]||p.goalDefault })),[posts,goals]);

  const TT=({active,payload,label})=>{ if(!active||!payload?.length)return null; return <div style={{background:"white",border:"1px solid #E4E2DC",borderRadius:10,padding:"8px 12px",fontSize:11,boxShadow:"0 4px 14px rgba(0,0,0,0.08)"}}><div style={{color:"#5E3A87",fontWeight:700,marginBottom:3}}>{label}</div>{payload.map((p,i)=><div key={i} style={{color:p.color}}>{p.name}: <b>{p.value}</b></div>)}</div>; };

  return (
    <div className="inner fade-in">
      <div className="ph">
        <div>
          <div className="ph-title">Dashboard</div>
          <div className="ph-sub">{now.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</div>
        </div>
        <button className="btn btn-p" onClick={()=>onNew()}>+ Nuevo post</button>
      </div>

      {alerts.length>0 && <div style={{marginBottom:18,display:"flex",flexDirection:"column",gap:8}}>
        {alerts.map((a,i)=>(
          <div key={i} style={{background:a.bg,border:`1px solid ${a.border}`,borderLeft:`4px solid ${a.color}`,borderRadius:10,padding:"10px 14px",display:"flex",alignItems:"flex-start",gap:10}}>
            <span style={{fontSize:16,flexShrink:0}}>{a.icon}</span>
            <div><div style={{fontSize:13,fontWeight:700,color:a.color}}>{a.title}</div>
              {a.items.map((it,j)=><div key={j} style={{fontSize:11,color:"#6B6477",marginTop:2}}>{it}</div>)}
            </div>
          </div>
        ))}
      </div>}

      {/* Weekly Checklist */}
      <div className="ccard" style={{marginBottom:14}}>
        <div className="ctitle">Checklist de la semana</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))",gap:8}}>
          {weekChecklist.map((item,i)=>(
            <div key={i} style={{padding:"9px 11px",background:item.hasPost?"#F0FDF4":item.isPast?"#FEF2F2":"#F9F8F6",border:`1px solid ${item.hasPost?"rgba(4,120,87,0.25)":item.isPast?"rgba(220,38,38,0.2)":"#E4E2DC"}`,borderRadius:9}}>
              <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}>
                <span style={{fontSize:12}}>{item.hasPost?"✅":item.isPast?"❌":"⬜"}</span>
                <span style={{fontSize:10,fontWeight:700,color:PLATFORMS[item.platform]?.color}}>{PLATFORMS[item.platform]?.name}</span>
              </div>
              <div style={{fontSize:10,color:"#6B6477"}}>{item.dayName} {item.date?.slice(5)}</div>
              <div style={{fontSize:9,color:"#A09AA8",marginTop:2}}>{item.type}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="stat-grid">
        {[
          {label:"Posts totales",   value:stats.total,    sub:"en todas las plataformas",       color:"#5E3A87",pct:100},
          {label:"Publicados mes",  value:stats.pubMonth, sub:`${stats.pubTotal} publicados total`, color:"#047857",pct:stats.total?Math.round(stats.pubMonth/Math.max(stats.total,1)*100):0},
          {label:"Programados",     value:stats.sched,    sub:"listos para publicar",            color:"#1D4ED8",pct:stats.total?Math.round(stats.sched/Math.max(stats.total,1)*100):0},
          {label:"Ideas pendientes",value:ideas.length,   sub:"sin convertir a post",            color:"#B45309",pct:Math.min(100,ideas.length*12)},
        ].map(c=>(
          <div key={c.label} className="sc">
            <div className="sc-label">{c.label}</div>
            <div className="sc-value" style={{color:c.color}}>{c.value}</div>
            <div className="sc-sub">{c.sub}</div>
            <div className="sc-bar"><div className="sc-bar-fill" style={{width:`${c.pct}%`,background:c.color}}/></div>
          </div>
        ))}
      </div>

      <div className="row2">
        <div className="ccard">
          <div className="ctitle">Tendencia de contenido</div>
          <ResponsiveContainer width="100%" height={150}>
            <AreaChart data={trend} margin={{top:0,right:4,left:-22,bottom:0}}>
              <defs>
                <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#047857" stopOpacity={0.15}/><stop offset="95%" stopColor="#047857" stopOpacity={0}/></linearGradient>
                <linearGradient id="gQ" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.12}/><stop offset="95%" stopColor="#1D4ED8" stopOpacity={0}/></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DC" vertical={false}/>
              <XAxis dataKey="label" tick={{fill:"#A09AA8",fontSize:10}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fill:"#A09AA8",fontSize:10}} axisLine={false} tickLine={false} allowDecimals={false}/>
              <Tooltip content={<TT/>}/>
              <Area type="monotone" dataKey="pub" name="Publicado" stroke="#047857" strokeWidth={2} fill="url(#gP)"/>
              <Area type="monotone" dataKey="prog" name="Programado" stroke="#1D4ED8" strokeWidth={2} fill="url(#gQ)"/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="ccard">
          <div className="ctitle">Estado del contenido</div>
          {byStatus.length===0?<div style={{textAlign:"center",padding:"30px 0",color:"var(--td)",fontSize:12}}>Sin datos aun</div>:<>
            <ResponsiveContainer width="100%" height={110}><PieChart><Pie data={byStatus} cx="50%" cy="50%" innerRadius={30} outerRadius={48} paddingAngle={3} dataKey="value">{byStatus.map((e,i)=><Cell key={i} fill={e.color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer>
            <div style={{display:"flex",flexWrap:"wrap",gap:"5px 10px",marginTop:6}}>
              {byStatus.map(s=><div key={s.name} style={{display:"flex",alignItems:"center",gap:5,fontSize:10}}><div style={{width:6,height:6,borderRadius:"50%",background:s.color}}/><span style={{color:"var(--tm)"}}>{s.name}</span><span style={{color:s.color,fontWeight:800}}>{s.value}</span></div>)}
            </div>
          </>}
        </div>
      </div>

      <div className="row22">
        <div className="ccard">
          <div className="ctitle">Posts por plataforma</div>
          {byPlatform.map(p=>(
            <div key={p.key} className="plat-br">
              <div className="plat-br-name" style={{color:p.color}}>{p.name}</div>
              <div className="plat-br-track"><div className="plat-br-fill" style={{width:`${Math.round(p.total/maxP*100)}%`,background:p.color}}/></div>
              <div className="plat-br-num" style={{color:p.color}}>{p.total}</div>
            </div>
          ))}
        </div>
        <div className="ccard">
          <div className="ctitle">Proximos 7 dias <span style={{background:"rgba(29,78,216,0.1)",color:"#1D4ED8",padding:"2px 6px",borderRadius:4,fontSize:10,fontWeight:700}}>{upcoming.length}</span></div>
          {upcoming.length===0?<div style={{textAlign:"center",padding:"20px 0",color:"var(--td)",fontSize:12}}>Sin posts programados</div>:
            <div className="up-list">{upcoming.map(p=>{const pl=PLATFORMS[p.platform];return(
              <div key={p.id} className="up-item" onClick={()=>onEdit(p)}>
                <div className="up-dot" style={{background:pl?.color}}/>
                <div className="up-info"><div className="up-title">{p.title||"Sin titulo"}</div><div className="up-meta" style={{color:pl?.color}}>{pl?.name}</div></div>
                <div className="up-date">{p.scheduledDate?.slice(5)}</div>
              </div>
            );})}
            </div>
          }
        </div>
      </div>

      <div className="ccard">
        <div className="ctitle">Cobertura semanal <span style={{fontSize:10,color:"var(--tm)",fontWeight:500,textTransform:"none",letterSpacing:0}}>vs meta de publicacion</span></div>
        <div className="cov-grid">
          {coverage.map(c=>{const pct=Math.min(100,Math.round(c.count/Math.max(c.goal,1)*100));const ok=c.count>=c.goal;return(
            <div key={c.key} className={`cov-cell${ok?" ok":""}`}>
              <div className="cov-name">{c.name}</div>
              <div className="cov-val" style={{color:ok?c.color:"var(--tm)"}}>{c.count}</div>
              <div className="cov-goal">meta {c.goal}/sem</div>
              <div className="cov-bar"><div className="cov-bar-fill" style={{width:`${pct}%`,background:c.color}}/></div>
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

// ── STRATEGY ──────────────────────────────────────────────────────────────────
const OBJETIVOS = [
  { id:"stevie", titulo:"Gold Stevie Award — Thought Leader of the Year", categoria:"Logro activo 2026", color:"#B45309", bg:"#FFFBEB", descripcion:"24th Annual American Business Awards. 3,600+ nominaciones, 250+ jueces. El mas importante de todos los awards.", requisitos:[], acciones:["Incluirlo en cada bio","Mencionarlo en LinkedIn al menos 1x/mes","Usarlo como credencial en pitches para Forbes y NRF"], deadline:"Activo 2026" },
  { id:"nrf", titulo:"NRF Retail Voices 2027", categoria:"Prioridad maxima", color:"#1D4ED8", bg:"#EFF6FF", descripcion:"El reconocimiento mas importante en retail tech a nivel global.", requisitos:["Presencia consistente en LinkedIn con POV de retail tech","Articulos en medios especializados de retail","Speaking engagements en eventos retail","Engagement activo en ecosistema NRF","Casos de estudio de clientes Biwitech"], acciones:["Publicar 3x/semana en LinkedIn sobre retail tech","Comentar posts de NRF semanalmente","Aplicar a speaking en eventos retail 2026","Conectar con equipo NRF en LinkedIn"], deadline:"Aplicacion: Q4 2026" },
  { id:"rethink", titulo:"Rethink Retail Top Retail Expert", categoria:"Prioridad maxima", color:"#047857", bg:"#F0FDF4", descripcion:"Ser reconocida como Top Retail Expert — referente en retail tech para LatAm y USA.", requisitos:["Contenido original con perspectiva unica","Mencionada en medios de retail","Comunidad activa","Participacion en ecosistema Rethink"], acciones:["Usar #RetailTech #RetailInnovation en todos los posts","Pitch para podcast de Rethink Retail","POV unico: hardware + AI + LatAm"], deadline:"Aplicacion: Q3 2026" },
  { id:"forbes", titulo:"Forbes — Contribuidora o Feature", categoria:"Meta 12-18 meses", color:"#B45309", bg:"#FFFBEB", descripcion:"Aparecer en Forbes como contribuidora o en un articulo feature.", requisitos:["Track record en medios reconocidos","Libro publicado — ya tienes","Awards multiples — ya tienes","Voz reconocible con POV unico"], acciones:["Aplicar a Forbes Technology Council","Conectar con periodistas de retail tech","Pitch: 'What Latin America Is Teaching the US About Retail Tech'"], deadline:"Target: Q2 2027" },
  { id:"poderosas", titulo:"Listas de Mujeres Poderosas", categoria:"Meta continuo", color:"#BE185D", bg:"#FDF2F8", descripcion:"Ser incluida en listas de mujeres influyentes en tech y business.", targets:[{nombre:"Inc. Magazine — Female Founders",estado:"pendiente"},{nombre:"Fast Company — Most Creative People",estado:"pendiente"},{nombre:"Hispanic Executive — Top 10 Latinas",estado:"pendiente"},{nombre:"Latina Style Magazine",estado:"pendiente"},{nombre:"KNOW Women — 100 Women to KNOW",estado:"2027 cycle"},{nombre:"TechRound — Top 50 Women (renovar)",estado:"activo 2026"},{nombre:"Prospanica — Latinas in Business",estado:"investigar"}], acciones:["Mantener bio actualizada","Solicitar nominaciones a colegas","Documentar todos los logros con fechas y links"], deadline:"Continuo" },
  { id:"wikipedia", titulo:"Wikipedia — Entrada completa", categoria:"Meta 12 meses", color:"#6D28D9", bg:"#F5F3FF", descripcion:"Convertir el Wikidata existente en una entrada completa de Wikipedia.", requisitos:["Coverage independiente en medios de alto perfil","Libro publicado — ya tienes","Awards multiples — ya tienes"], acciones:["Kirkus Reviews submission (segundo libro)","Publishers Weekly via BookLife ($25)","Pitch a TechCrunch sobre retail tech en LatAm"], deadline:"Target: Q1 2027" },
];

const CREDENCIALES = [
  { tipo:"Award",    nombre:"Gold Stevie Award — Thought Leader of the Year",       detalle:"Business Products · 24th Annual American Business Awards 2026 · 3,600+ nominaciones · 250+ jueces", estado:"activo" },
  { tipo:"Libro",    nombre:"How to Implement Self-Service Without Failing",         detalle:"Amazon #1 Hot New Release · Silver Nonfiction Book Award 2025", estado:"activo" },
  { tipo:"Award",    nombre:"WomenTech Global Awards — Bronze",                      detalle:"Chief in Tech Leader of the Year 2025", estado:"activo" },
  { tipo:"Award",    nombre:"Top Tech Innovators 2025",                              detalle:"The CEO Magazine", estado:"activo" },
  { tipo:"Award",    nombre:"Top 50 Women in Startups & Tech 2026",                 detalle:"TechRound", estado:"activo" },
  { tipo:"Juez",     nombre:"Globee Awards Judge",                                   detalle:"2025", estado:"activo" },
  { tipo:"Juez",     nombre:"BIG AI Excellence Awards Judge",                        detalle:"2026", estado:"activo" },
  { tipo:"Aplicacion",nombre:"ISG Women in Technology Excellence Awards",            detalle:"AI Champion + Digital Innovator · Ceremonia Sep 10, 2026", estado:"pendiente" },
  { tipo:"Target",   nombre:"KNOW Women — 100 Women to KNOW",                       detalle:"Aplicacion 2027 · Gala en Phoenix", estado:"2027" },
  { tipo:"Embajadora",nombre:"WomenTech Network Global Ambassador",                  detalle:"Circle Leader activa", estado:"activo" },
  { tipo:"Libro 2",  nombre:"Segunda edicion — How to Implement Self-Service",       detalle:"180-220 pags · AI, RFID, Agentic · BookLife Prize Oct 2026 ($119)", estado:"en progreso" },
];

function EstrategiaView() {
  const [tab,setTab]=useState("objetivos");
  const tabs=[{key:"objetivos",label:"Objetivos"},{key:"credenciales",label:"Credenciales"},{key:"reglas",label:"Reglas de Contenido"},{key:"frecuencia",label:"Frecuencia"}];
  return (
    <div className="inner fade-in">
      <div className="ph"><div><div className="ph-title">Estrategia de Marca</div><div className="ph-sub">Plan estrategico 2026-2027 · Adriana Rivas</div></div></div>
      <div style={{display:"flex",gap:6,marginBottom:24,borderBottom:"1px solid #E4E2DC"}}>
        {tabs.map(t=><button key={t.key} onClick={()=>setTab(t.key)} style={{padding:"9px 18px",border:"none",background:"none",cursor:"pointer",fontFamily:"inherit",fontSize:13,fontWeight:tab===t.key?700:400,color:tab===t.key?"#5E3A87":"#6B6477",borderBottom:tab===t.key?"2px solid #5E3A87":"2px solid transparent",transition:"all 0.15s",marginBottom:-1}}>{t.label}</button>)}
      </div>
      {tab==="objetivos"&&(
        <div>
          <div style={{background:"#F0EBF8",border:"1px solid rgba(94,58,135,0.2)",borderRadius:12,padding:"12px 16px",marginBottom:20,fontSize:13,color:"#4A2C6E",lineHeight:1.7}}>
            <b>Vision 2027:</b> Ser la voz de referencia en retail tech para LatAm y USA, reconocida por NRF, Rethink Retail y Forbes como experta en hardware, AI y mercados emergentes.
          </div>
          {OBJETIVOS.map(obj=>(
            <div key={obj.id} style={{background:"white",border:`1px solid ${obj.color}33`,borderLeft:`4px solid ${obj.color}`,borderRadius:14,padding:20,marginBottom:14,boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>
              <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:10}}>
                <div>
                  <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,fontWeight:600,color:obj.color}}>{obj.titulo}</div>
                  <div style={{fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:1,color:obj.color,opacity:.7,marginTop:2}}>{obj.categoria}</div>
                </div>
                <div style={{fontSize:10,fontWeight:700,background:obj.bg,color:obj.color,padding:"4px 10px",borderRadius:20,border:`1px solid ${obj.color}33`,whiteSpace:"nowrap"}}>{obj.deadline}</div>
              </div>
              <div style={{fontSize:13,color:"#6B6477",lineHeight:1.6,marginBottom:12}}>{obj.descripcion}</div>
              {obj.requisitos&&obj.requisitos.length>0&&<div style={{marginBottom:10}}><div style={{fontSize:10,fontWeight:800,textTransform:"uppercase",letterSpacing:1.5,color:"#A09AA8",marginBottom:6}}>Requisitos</div>{obj.requisitos.map((r,i)=><div key={i} style={{display:"flex",gap:8,fontSize:12,color:"#1A1720",marginBottom:4,alignItems:"flex-start"}}><span style={{color:obj.color,fontWeight:700,flexShrink:0}}>→</span>{r}</div>)}</div>}
              {obj.targets&&<div style={{marginBottom:12}}><div style={{fontSize:10,fontWeight:800,textTransform:"uppercase",letterSpacing:1.5,color:"#A09AA8",marginBottom:7}}>Listas Target</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6}}>{obj.targets.map((t,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",background:"#F9F8F6",borderRadius:7,fontSize:11}}><span style={{width:6,height:6,borderRadius:"50%",background:t.estado==="activo 2026"?"#047857":t.estado==="2027 cycle"?"#1D4ED8":"#E4E2DC",flexShrink:0}}/><div><div style={{fontWeight:600,color:"#1A1720"}}>{t.nombre}</div><div style={{color:"#A09AA8",fontSize:10}}>{t.estado}</div></div></div>)}</div></div>}
              <div><div style={{fontSize:10,fontWeight:800,textTransform:"uppercase",letterSpacing:1.5,color:"#A09AA8",marginBottom:6}}>Acciones clave</div>{obj.acciones.map((a,i)=><div key={i} style={{display:"flex",gap:8,fontSize:12,color:"#1A1720",marginBottom:4,alignItems:"flex-start"}}><span style={{color:"#047857",fontWeight:700,flexShrink:0}}>✓</span>{a}</div>)}</div>
            </div>
          ))}
        </div>
      )}
      {tab==="credenciales"&&(
        <div>
          <div style={{fontSize:13,color:"#6B6477",lineHeight:1.7,marginBottom:20}}>Todas tus credenciales activas y en progreso. Usa esto como referencia al escribir bios, pitches y aplicaciones.</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            {CREDENCIALES.map((c,i)=>{
              const ec=c.estado==="activo"?"#047857":c.estado==="en progreso"?"#B45309":c.estado==="pendiente"?"#1D4ED8":"#6B7280";
              const eb=c.estado==="activo"?"#F0FDF4":c.estado==="en progreso"?"#FFFBEB":c.estado==="pendiente"?"#EFF6FF":"#F9FAFB";
              return <div key={i} style={{background:"white",border:"1px solid #E4E2DC",borderRadius:12,padding:14,boxShadow:"0 1px 4px rgba(0,0,0,0.04)",display:"flex",gap:10,alignItems:"flex-start"}}>
                <div style={{padding:"3px 7px",borderRadius:6,fontSize:9,fontWeight:800,textTransform:"uppercase",letterSpacing:.5,background:"#F0EBF8",color:"#5E3A87",flexShrink:0,marginTop:2}}>{c.tipo}</div>
                <div style={{flex:1}}><div style={{fontSize:13,fontWeight:700,color:"#1A1720",marginBottom:3}}>{c.nombre}</div><div style={{fontSize:11,color:"#6B6477",marginBottom:6}}>{c.detalle}</div><span style={{padding:"2px 7px",borderRadius:20,fontSize:10,fontWeight:700,background:eb,color:ec,border:`1px solid ${ec}33`}}>{c.estado}</span></div>
              </div>;
            })}
          </div>
        </div>
      )}
      {tab==="frecuencia"&&(
        <div>
          <div style={{background:"white",border:"1px solid #E4E2DC",borderRadius:14,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,fontWeight:600,marginBottom:16}}>Calendario de publicacion semanal</div>
            {[{dia:"Lunes",items:[{p:"linkedin",t:"Articulo",f:"Semanas impares (1,3,5...)"},{p:"medium",t:"Articulo",f:"Semanas pares (2,4,6...)"}]},{dia:"Martes",items:[{p:"instagram",t:"Post — Pillar rotacion",f:"Todas las semanas"}]},{dia:"Miercoles",items:[{p:"blog",t:"Articulo",f:"Todas las semanas"}]},{dia:"Jueves",items:[{p:"linkedin",t:"Post corto",f:"Todas las semanas"},{p:"x",t:"Amplificacion blog mie",f:"Todas las semanas"}]},{dia:"Viernes",items:[{p:"instagram",t:"Post — Pillar rotacion",f:"Todas las semanas"}]},{dia:"Sabado",items:[{p:"blog",t:"Articulo",f:"Todas las semanas"},{p:"x",t:"Amplificacion blog sab",f:"Todas las semanas"}]},{dia:"Domingo",items:[{p:"instagram",t:"Post — Pillar rotacion",f:"Todas las semanas"}]}].map((row,i)=>(
              <div key={i} style={{display:"flex",gap:12,marginBottom:10,paddingBottom:10,borderBottom:"1px solid #F4F3F0"}}>
                <div style={{width:70,flexShrink:0,fontSize:12,fontWeight:700,color:"#1A1720",paddingTop:4}}>{row.dia}</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                  {row.items.map((item,j)=>(
                    <div key={j} style={{padding:"5px 10px",background:PLATFORMS[item.p]?.bg,border:`1px solid ${PLATFORMS[item.p]?.color}33`,borderRadius:8}}>
                      <span style={{fontSize:11,fontWeight:700,color:PLATFORMS[item.p]?.color}}>{PLATFORMS[item.p]?.name}</span>
                      <span style={{fontSize:10,color:"#6B6477",marginLeft:5}}>{item.t}</span>
                      <div style={{fontSize:9,color:"#A09AA8"}}>{item.f}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div style={{marginTop:10,padding:"10px 14px",background:"#FDF2F8",borderRadius:8,fontSize:12,color:"#BE185D",border:"1px solid rgba(190,24,93,0.15)"}}>
              <b>Regla Instagram:</b> Solo Women in the C-Suite. Motivacional, liderazgo, logros personales. NUNCA retail tech ni blog.
            </div>
          </div>
        </div>
      )}
      {tab==="reglas"&&(
        <div>
          {[{titulo:"Escritura — Siempre",color:"#5E3A87",reglas:["Escribir a prueba de AI detector: natural, humano, variado","Usar puntuacion (comas, dos puntos, puntos) en vez de guiones","Sin primera persona en articulos de industria — usar 'The pattern is consistent across markets...'","Oraciones cortas. Interrumpir parrafos largos.","Sin frases genericas — ser especifica y directa","Correr ZeroGPT antes de publicar — objetivo: menos de 10% AI"]},{titulo:"LinkedIn — Reglas especificas",color:"#1D4ED8",reglas:["Formato: POV fuerte, Insight con dato, o Behind the scenes de juez","Links SIEMPRE en comentarios, nunca en el cuerpo del post","Articulo largo: cada dos lunes en semanas impares","Post corto: cada jueves","No publicar sobre Instagram ni vida personal — solo retail tech"]},{titulo:"Instagram — Reglas especificas",color:"#BE185D",reglas:["SOLO Women in the C-Suite: motivacional, liderazgo, logros personales","NUNCA retail tech, blog, ni contenido de trabajo","3 posts por semana: martes, viernes, domingo","Rotacion de 5 pillars: Quote, Logro, Leccion, Behind the scenes, Community","Paleta: #5E3A87 purple, black, white"]},{titulo:"Blog vs Medium — Segmentacion",color:"#047857",reglas:["Blog (adrianarivas.tech): retail tech, ERP, self-service — contenido profesional","Medium: voz personal, liderazgo, Founder's Journal, Women in Tech","Founder's Journal y Women in Tech son categorias EXCLUSIVAS de Medium","NO cross-posting del mismo contenido entre blog y Medium"]}].map((s,i)=>(
            <div key={i} style={{background:"white",border:`1px solid ${s.color}22`,borderLeft:`4px solid ${s.color}`,borderRadius:12,padding:18,marginBottom:14,boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>
              <div style={{fontSize:14,fontWeight:700,color:s.color,marginBottom:12}}>{s.titulo}</div>
              {s.reglas.map((r,j)=><div key={j} style={{display:"flex",gap:10,fontSize:12,color:"#1A1720",marginBottom:7,alignItems:"flex-start",lineHeight:1.5}}><span style={{color:s.color,fontWeight:700,flexShrink:0}}>→</span>{r}</div>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── METRICS VIEW ──────────────────────────────────────────────────────────────
const METRICS_CONFIG = {
  linkedin:  { label:"LinkedIn",  color:"#1D4ED8", bg:"#EFF6FF", url:"linkedin.com/analytics/creator", fields:[{key:"impressions",label:"Impresiones",tip:"Veces que vieron tus posts"},{key:"interactions",label:"Interacciones",tip:"Likes + comentarios + compartidos"},{key:"newFollowers",label:"Seguidores nuevos",tip:""},{key:"profileViews",label:"Visitas al perfil",tip:""}] },
  instagram: { label:"Instagram", color:"#BE185D", bg:"#FDF2F8", url:"App → Dashboard profesional → Insights", fields:[{key:"reach",label:"Alcance",tip:"Cuentas unicas"},{key:"impressions",label:"Impresiones",tip:"Total de veces"},{key:"interactions",label:"Interacciones",tip:"Likes + comentarios + guardados"},{key:"newFollowers",label:"Seguidores nuevos",tip:""}] },
  x:         { label:"X",        color:"#1F2937", bg:"#F9FAFB", url:"analytics.twitter.com", fields:[{key:"impressions",label:"Impresiones",tip:""},{key:"interactions",label:"Interacciones",tip:""},{key:"newFollowers",label:"Seguidores nuevos",tip:""}] },
  blog:      { label:"Blog",     color:"#6D28D9", bg:"#F5F3FF", url:"Google Analytics o Jetpack", fields:[{key:"visits",label:"Visitas unicas",tip:""},{key:"pageviews",label:"Paginas vistas",tip:""},{key:"topArticle",label:"Articulo mas leido",tip:"",isText:true}] },
  medium:    { label:"Medium",   color:"#047857", bg:"#F0FDF4", url:"medium.com/me/stats", fields:[{key:"views",label:"Vistas",tip:""},{key:"reads",label:"Lecturas",tip:""},{key:"fans",label:"Fans (claps)",tip:""}] },
};

function MetricsView({ metrics, onUpdateMetric }) {
  const now = new Date();
  const getWeekKey = d => { const dt=new Date(d); dt.setHours(0,0,0,0); dt.setDate(dt.getDate()-dt.getDay()); return dt.toISOString().slice(0,10); };
  const currentWeek = getWeekKey(now);
  const [activeWeek,setActiveWeek]=useState(currentWeek);
  const [activeTab,setActiveTab]=useState("linkedin");
  const [aiLoading,setAiLoading]=useState(false);
  const [aiAnalysis,setAiAnalysis]=useState("");
  const [saved,setSaved]=useState(false);

  const weekData = metrics[activeWeek]||{};
  const platData = weekData[activeTab]||{};

  function setValue(field,value) {
    const newPlatData = { ...platData, [field]:value };
    const newWeekData = { ...weekData, [activeTab]:newPlatData };
    onUpdateMetric(activeWeek, newWeekData);
    setSaved(false);
  }

  const weeks=[];
  for(let i=0;i<8;i++){
    const d=new Date(now); d.setDate(d.getDate()-(d.getDay()+i*7));
    const key=getWeekKey(d);
    weeks.push({ key, label:`Sem ${d.toLocaleDateString("es-ES",{day:"2-digit",month:"short"})}`, hasData:!!(metrics[key]&&Object.keys(metrics[key]).length>0) });
  }

  async function runAnalysis() {
    setAiLoading(true); setAiAnalysis("");
    try {
      const summary=Object.entries(metrics[activeWeek]||{}).map(([plat,data])=>{
        const cfg=METRICS_CONFIG[plat];
        const lines=Object.entries(data).map(([k,v])=>`  ${k}: ${v}`).join("\n");
        return `${cfg?.label}:\n${lines}`;
      }).join("\n\n");
      if(!summary.trim()){ setAiAnalysis("No hay datos ingresados esta semana."); setAiLoading(false); return; }
      const result=await callAI(`${AI_CTX}\n\nAnaliza las metricas de esta semana y responde en espanol:\n\n1. RESUMEN (2 lineas): que paso esta semana\n2. LO QUE FUNCIONO: especifico por plataforma\n3. LO QUE NO FUNCIONO: honesto y especifico\n4. 3 ACCIONES concretas para la proxima semana\n5. TIPO DE CONTENIDO recomendado por plataforma\n\nDatos:\n${summary}\n\nSe directo, practico. Sin frases genericas.`);
      setAiAnalysis(result);
    } catch { setAiAnalysis("Error al conectar con la IA."); }
    setAiLoading(false);
  }

  const cfg=METRICS_CONFIG[activeTab];
  return (
    <div className="inner fade-in">
      <div className="ph">
        <div><div className="ph-title">Metricas Semanales</div><div className="ph-sub">Revisa cada domingo · 20 minutos · 5 plataformas</div></div>
        <button className="btn btn-p" disabled={aiLoading} onClick={runAnalysis}>{aiLoading?<span className="spin"/>:"✦"} {aiLoading?"Analizando...":"Analizar con IA"}</button>
      </div>
      <div style={{display:"flex",gap:6,marginBottom:20,flexWrap:"wrap"}}>
        {weeks.map(w=><button key={w.key} onClick={()=>setActiveWeek(w.key)} style={{padding:"6px 13px",borderRadius:20,fontSize:11,fontWeight:600,cursor:"pointer",border:"1px solid",borderColor:activeWeek===w.key?"#5E3A87":"#E4E2DC",background:activeWeek===w.key?"#F0EBF8":"white",color:activeWeek===w.key?"#5E3A87":"#6B6477",fontFamily:"inherit"}}>{w.label}{w.hasData&&<span style={{width:6,height:6,borderRadius:"50%",background:"#047857",display:"inline-block",marginLeft:5,verticalAlign:"middle"}}/>}</button>)}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
        <div>
          {Object.entries(METRICS_CONFIG).map(([key,c])=>{
            const hasData=!!(metrics[activeWeek]?.[key]&&Object.values(metrics[activeWeek][key]).some(v=>v));
            return <button key={key} onClick={()=>setActiveTab(key)} style={{display:"flex",alignItems:"center",gap:10,width:"100%",padding:"10px 14px",borderRadius:9,border:"1px solid",borderColor:activeTab===key?c.color:"#E4E2DC",background:activeTab===key?c.bg:"white",cursor:"pointer",fontFamily:"inherit",transition:"all 0.15s",marginBottom:6}}>
              <span style={{width:8,height:8,borderRadius:"50%",background:hasData?"#047857":"#E4E2DC",flexShrink:0}}/>
              <span style={{fontSize:13,fontWeight:activeTab===key?700:500,color:activeTab===key?c.color:"#6B6477",flex:1,textAlign:"left"}}>{c.label}</span>
              <span style={{fontSize:10,color:hasData?"#047857":"#A09AA8",fontWeight:700}}>{hasData?"✓ Datos":"Pendiente"}</span>
            </button>;
          })}
        </div>
        <div style={{background:"white",border:"1px solid #E4E2DC",borderRadius:14,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,fontWeight:600,color:cfg.color,marginBottom:4}}>{cfg.label}</div>
          <div style={{fontSize:10,color:"#A09AA8",marginBottom:16}}>{cfg.url}</div>
          {cfg.fields.map(f=>(
            <div key={f.key} style={{marginBottom:12}}>
              <div style={{fontSize:11,fontWeight:700,color:"#1A1720",textTransform:"uppercase",letterSpacing:1,marginBottom:5}}>{f.label} {f.tip&&<span style={{fontSize:10,color:"#A09AA8",fontWeight:400,textTransform:"none"}}>— {f.tip}</span>}</div>
              {f.isText?<input className="finput" value={platData[f.key]||""} onChange={e=>setValue(f.key,e.target.value)} placeholder="Nombre del articulo..."/>:<input type="number" className="finput" value={platData[f.key]||""} onChange={e=>setValue(f.key,e.target.value)} placeholder="0" min="0"/>}
            </div>
          ))}
          <button className="btn btn-p" style={{width:"100%",justifyContent:"center",marginTop:4}} onClick={()=>setSaved(true)}>{saved?"✓ Guardado en Supabase":"Guardar "+cfg.label}</button>
        </div>
      </div>
      {aiAnalysis&&<div style={{background:"#F0EBF8",border:"1px solid rgba(94,58,135,0.2)",borderRadius:14,padding:20,marginBottom:16}}>
        <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:2,color:"#5E3A87",marginBottom:12}}>✦ Analisis IA — Semana del {activeWeek}</div>
        <div style={{fontSize:13,lineHeight:1.8,color:"#1A1720",whiteSpace:"pre-wrap"}}>{aiAnalysis}</div>
      </div>}
      <div style={{background:"white",border:"1px solid #E4E2DC",borderRadius:14,padding:18,boxShadow:"0 1px 4px rgba(0,0,0,0.04)"}}>
        <div style={{fontSize:10,fontWeight:700,textTransform:"uppercase",letterSpacing:1.8,color:"#A09AA8",marginBottom:14}}>Resumen de la semana — {activeWeek}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:10}}>
          {Object.entries(METRICS_CONFIG).map(([key,c])=>{
            const data=metrics[activeWeek]?.[key]||{};
            const mainVal=data.impressions||data.reach||data.views||data.visits||"—";
            const hasData=Object.values(data).some(v=>v);
            return <div key={key} onClick={()=>setActiveTab(key)} style={{background:hasData?c.bg:"#F9F8F6",border:`1px solid ${hasData?c.color+"33":"#E4E2DC"}`,borderRadius:11,padding:"12px 8px",textAlign:"center",cursor:"pointer"}}>
              <div style={{fontSize:9,fontWeight:700,color:c.color,textTransform:"uppercase",letterSpacing:.5,marginBottom:4}}>{c.label}</div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,fontWeight:600,color:hasData?c.color:"#A09AA8",lineHeight:1}}>{hasData?mainVal:"—"}</div>
              <div style={{fontSize:9,color:"#A09AA8",marginTop:4}}>{hasData?"impresiones / vistas":"sin datos"}</div>
            </div>;
          })}
        </div>
      </div>
    </div>
  );
}

// ── CALENDAR VIEW ─────────────────────────────────────────────────────────────
function CalendarView({ posts, pf, onNew, onEdit }) {
  const now=new Date();
  const [cd,setCd]=useState({m:now.getMonth(),y:now.getFullYear()});
  const [popup,setPopup]=useState(null);
  const dim=new Date(cd.y,cd.m+1,0).getDate(), fd=new Date(cd.y,cd.m,1).getDay();
  const cells=[...Array(fd).fill(null),...Array.from({length:dim},(_,i)=>i+1)];
  const pfd=day=>{const ds=`${cd.y}-${String(cd.m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;return posts.filter(p=>p.scheduledDate===ds&&(pf==="all"||p.platform===pf));};
  const isToday=d=>d===now.getDate()&&cd.m===now.getMonth()&&cd.y===now.getFullYear();
  // Expected posts based on rules
  const isExpected=day=>{
    const ds=`${cd.y}-${String(cd.m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    const dow=new Date(ds).getDay();
    const wn=Math.ceil(day/7);
    return SCHEDULE_RULES.some(r=>{
      if(r.day!==dow) return false;
      if(r.freq==="odd_weeks"&&wn%2===0) return false;
      if(r.freq==="even_weeks"&&wn%2!==0) return false;
      return true;
    });
  };
  return(
    <div className="inner fade-in" onClick={()=>setPopup(null)}>
      <div className="ph"><div><div className="ph-title">Calendario</div><div className="ph-sub">Planifica tu contenido mensual</div></div></div>
      <div className="cal-nav">
        <button className="btn btn-g btn-icon" onClick={()=>setCd(d=>d.m===0?{m:11,y:d.y-1}:{m:d.m-1,y:d.y})}>{"<"}</button>
        <div className="cal-month">{MONTHS_ES[cd.m]} {cd.y}</div>
        <button className="btn btn-g btn-icon" onClick={()=>setCd(d=>d.m===11?{m:0,y:d.y+1}:{m:d.m+1,y:d.y})}>{">"}</button>
        <button className="btn btn-g btn-sm" onClick={()=>setCd({m:now.getMonth(),y:now.getFullYear()})}>Hoy</button>
      </div>
      <div className="cal-grid">
        {DAYS_ES.map(d=><div key={d} style={{textAlign:"center",fontSize:9,fontWeight:700,color:"#A09AA8",textTransform:"uppercase",letterSpacing:1.5,padding:"6px 0 10px"}}>{d}</div>)}
        {cells.map((day,i)=>{
          if(!day) return <div key={"e"+i} className="cal-cell empty"/>;
          const dp=pfd(day);
          const exp=isExpected(day)&&dp.length===0;
          return(
            <div key={day} className={`cal-cell${isToday(day)?" today":""}${exp?" expected":""}`} onClick={e=>{e.stopPropagation();if(dp.length===0){onNew(`${cd.y}-${String(cd.m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`);}else{const r=e.currentTarget.getBoundingClientRect();setPopup({day,posts:dp,top:Math.min(r.bottom+4,window.innerHeight-220),left:Math.min(r.left,window.innerWidth-220)});}}}>
              <div className="cal-num">{day}</div>
              {exp&&<div style={{fontSize:8,color:"#A09AA8",marginTop:2}}>esperado</div>}
              {dp.length>0&&(
                <div style={{marginTop:3}}>
                  {dp.slice(0,2).map((p,j)=>(
                    <div key={j} style={{display:"flex",alignItems:"center",gap:3,marginBottom:2}}>
                      <div style={{width:5,height:5,borderRadius:"50%",background:PLATFORMS[p.platform]?.color||"#888",flexShrink:0}}/>
                      <div style={{fontSize:8,lineHeight:1.3,fontWeight:600,color:PLATFORMS[p.platform]?.color||"#888",overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",maxWidth:"calc(100% - 10px)"}}>{p.title||"Sin titulo"}</div>
                    </div>
                  ))}
                  {dp.length>2&&<div style={{fontSize:8,color:"var(--td)",marginTop:1}}>+{dp.length-2} mas</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {popup&&<div className="day-pop" style={{top:popup.top,left:popup.left}} onClick={e=>e.stopPropagation()}>
        <div className="dp-title">{String(popup.day).padStart(2,"0")} {MONTHS_ES[cd.m]}</div>
        {popup.posts.map(p=><div key={p.id} className="dp-item" onClick={()=>{onEdit(p);setPopup(null);}}>
          <div className="dp-item-title">{p.title||"Sin titulo"}</div>
          <div className="dp-item-meta" style={{color:PLATFORMS[p.platform]?.color}}>{PLATFORMS[p.platform]?.name} · {p.scheduledTime||"Sin hora"} · {STATUSES.find(s=>s.key===p.status)?.label}</div>
        </div>)}
        <button className="btn btn-p btn-sm" style={{width:"100%",marginTop:6,justifyContent:"center"}} onClick={()=>{const ds=`${cd.y}-${String(cd.m+1).padStart(2,"0")}-${String(popup.day).padStart(2,"0")}`;onNew(ds);setPopup(null);}}>+ Agregar post</button>
      </div>}
    </div>
  );
}

// ── POSTS VIEW ────────────────────────────────────────────────────────────────
function PostsView({ posts, pf, onEdit, onNew }) {
  const [sf,setSf]=useState("all");
  const filtered=[...posts].filter(p=>(pf==="all"||p.platform===pf)&&(sf==="all"||p.status===sf)).sort((a,b)=>{if(a.scheduledDate&&b.scheduledDate)return a.scheduledDate.localeCompare(b.scheduledDate);if(a.scheduledDate)return-1;if(b.scheduledDate)return 1;return new Date(b.createdAt)-new Date(a.createdAt);});
  return(
    <div className="inner fade-in">
      <div className="ph"><div><div className="ph-title">Posts</div><div className="ph-sub">{posts.length} posts en total</div></div><button className="btn btn-p" onClick={()=>onNew()}>+ Nuevo</button></div>
      <div className="filters">
        <button className={"fc"+(sf==="all"?" active":"")} onClick={()=>setSf("all")}>Todos</button>
        {STATUSES.map(s=><button key={s.key} className={"fc"+(sf===s.key?" active":"")} onClick={()=>setSf(s.key)} style={sf===s.key?{borderColor:s.color,color:s.color,background:s.bg}:{}}>{s.label}</button>)}
      </div>
      {filtered.length===0?<div className="empty"><div className="empty-icon">-</div><div className="empty-text">No hay posts.<br/>Crea el primero!</div></div>:
        <div className="pgrid">{filtered.map(p=>{const pl=PLATFORMS[p.platform],st=STATUSES.find(s=>s.key===p.status);return(
          <div key={p.id} className="pcard" onClick={()=>onEdit(p)}>
            <div className="pcard-head"><div className="pbadge" style={{background:pl?.bg,color:pl?.color}}>{pl?.icon} {pl?.name}</div><div className="sbadge" style={{background:st?.bg,color:st?.color}}>{st?.label}</div></div>
            <div className="pcard-title">{p.title||"Sin titulo"}</div>
            <div className="pcard-body">{p.content||<span style={{color:"var(--td)"}}>Sin contenido</span>}</div>
            {p.scheduledDate&&<div className="pcard-date">📅 {p.scheduledDate}{p.scheduledTime?" · "+p.scheduledTime:""}</div>}
          </div>
        );})}
        </div>
      }
    </div>
  );
}

// ── IDEAS VIEW ────────────────────────────────────────────────────────────────
function IdeasView({ ideas, onAdd, onConvert, onDelete }) {
  const [text,setText]=useState(""), [pf,setPf]=useState("all");
  const allPlatforms=[{key:"all",name:"General",color:"#5E3A87",bg:"#F0EBF8"},...Object.entries(PLATFORMS).map(([k,p])=>({key:k,name:p.name,color:p.color,bg:p.bg}))];
  return(
    <div className="inner fade-in">
      <div className="ph"><div><div className="ph-title">Ideas Bank</div><div className="ph-sub">Captura ideas antes de que se vayan · {ideas.length} guardadas</div></div></div>
      <div className="cap-box">
        <textarea className="cap-ta" placeholder="Que idea tienes? Escribela aqui... (Ctrl+Enter para guardar)" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key==="Enter"&&text.trim()){onAdd({id:genId(),platform:pf,content:text.trim(),createdAt:new Date().toISOString()});setText("");}}}/>
        <div className="cap-footer">
          <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
            {allPlatforms.map(p=><button key={p.key} onClick={()=>setPf(p.key)} style={{padding:"4px 9px",borderRadius:20,fontSize:10,fontWeight:700,cursor:"pointer",border:"1px solid",borderColor:pf===p.key?p.color:"#E4E2DC",background:pf===p.key?p.bg:"transparent",color:pf===p.key?p.color:"#6B6477",fontFamily:"inherit"}}>{p.name}</button>)}
          </div>
          <button className="btn btn-p btn-sm" onClick={()=>{if(text.trim()){onAdd({id:genId(),platform:pf,content:text.trim(),createdAt:new Date().toISOString()});setText("");}}} disabled={!text.trim()}>Guardar idea</button>
        </div>
      </div>
      {ideas.length===0?<div className="empty"><div className="empty-icon">*</div><div className="empty-text">Tu banco de ideas esta vacio.<br/>Empieza a capturar!</div></div>:
        <div className="igrid">{ideas.map(idea=>{const pl=idea.platform!=="all"?PLATFORMS[idea.platform]:null;return(
          <div key={idea.id} className="icard">
            {pl&&<div className="pbadge" style={{background:pl.bg,color:pl.color,display:"inline-flex",fontSize:10}}>{pl.icon} {pl.name}</div>}
            <div className="icard-text">{idea.content}</div>
            <div className="icard-foot">
              <div className="icard-date">{new Date(idea.createdAt).toLocaleDateString("es-ES",{day:"2-digit",month:"short"})}</div>
              <div className="icard-acts">
                <button className="btn btn-g btn-xs" onClick={()=>onConvert(idea)}>Post</button>
                <button className="btn btn-xs" style={{background:"rgba(239,68,68,0.08)",color:"#F87171",border:"1px solid rgba(239,68,68,0.2)"}} onClick={()=>onDelete(idea.id)}>x</button>
              </div>
            </div>
          </div>
        );})}
        </div>
      }
    </div>
  );
}

// ── SETTINGS ──────────────────────────────────────────────────────────────────
function Settings({ goals, setGoals, profile, setProfile }) {
  const integrations=[{key:"blog",name:"Blog / WordPress",note:"adrianarivas.tech",status:"ok"},{key:"linkedin",name:"LinkedIn",note:"Conectar via Metricool OAuth",status:"pending"},{key:"instagram",name:"Instagram",note:"Conectar cuenta de negocio en Metricool",status:"pending"},{key:"x",name:"X (Twitter)",note:"Conectar en Metricool",status:"pending"},{key:"medium",name:"Medium",note:"Sin API publica. Publicacion manual.",status:"manual"}];
  return(
    <div className="inner fade-in">
      <div className="ph"><div><div className="ph-title">Configuracion</div><div className="ph-sub">Perfil, metas e integraciones · Datos en Supabase</div></div></div>
      <div style={{background:"#F0FDF4",border:"1px solid rgba(4,120,87,0.2)",borderRadius:10,padding:"10px 16px",marginBottom:20,fontSize:12,color:"#047857",display:"flex",alignItems:"center",gap:8}}>
        ✅ <b>Conectado a Supabase</b> — Todos tus datos se guardan permanentemente en tu base de datos.
      </div>
      <div className="set-grid">
        <div className="scard">
          <div className="stitle">Tu perfil</div>
          <div className="pg2">
            {[["Nombre","name","Adriana Rivas"],["Web","website","adrianarivas.tech"],["LinkedIn","linkedin","adrianarivastech"],["Instagram","instagram","adrianarivas.tech"],["X","x","adriana_rivas_b"],["Medium","medium","adrianarivastech"]].map(([l,k,ph])=>(
              <div key={k} className="field"><div className="flabel">{l}</div><input className="finput" placeholder={ph} value={profile[k]||""} onChange={e=>setProfile(p=>({...p,[k]:e.target.value}))}/></div>
            ))}
          </div>
        </div>
        <div className="scard">
          <div className="stitle">Metas semanales</div>
          {Object.entries(PLATFORMS).map(([k,p])=>(
            <div key={k} className="goal-row">
              <div style={{display:"flex",alignItems:"center",gap:8,flex:1}}><span style={{fontSize:14,fontWeight:800,color:p.color}}>{p.icon}</span><div><div style={{fontSize:12,fontWeight:700,color:p.color}}>{p.name}</div><div style={{fontSize:9,color:"var(--td)"}}>{BEST_TIMES[k]?.join(" · ")}</div></div></div>
              <input type="number" min="1" max="30" className="goal-input" value={goals[k]||p.goalDefault} onChange={e=>setGoals(g=>({...g,[k]:parseInt(e.target.value)||1}))}/>
              <span style={{fontSize:10,color:"var(--tm)",whiteSpace:"nowrap"}}>posts/sem</span>
            </div>
          ))}
        </div>
        <div className="scard-full">
          <div className="stitle">Integraciones</div>
          <div className="tip-box">Conecta cada plataforma en <b>Metricool</b> para ver analytics reales. Este ContentStudio guarda todos tus datos en <b>Supabase</b> permanentemente.</div>
          {integrations.map(integ=>{const pl=PLATFORMS[integ.key];return(
            <div key={integ.key} className="integ-row">
              <div className="integ-icon-box" style={{background:pl?.bg,color:pl?.color}}>{pl?.icon}</div>
              <div className="integ-info"><div className="integ-name" style={{color:pl?.color}}>{integ.name}</div><div className="integ-note">{integ.note}</div></div>
              <div className={integ.status==="ok"?"badge-ok":integ.status==="pending"?"badge-pend":"badge-man"}>{integ.status==="ok"?"Activo":integ.status==="pending"?"Pendiente":"Manual"}</div>
              {integ.status==="pending"&&<a href="https://metricool.com" target="_blank" rel="noreferrer" className="btn btn-g btn-xs" style={{textDecoration:"none",marginLeft:6,flexShrink:0}}>Conectar</a>}
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

// ── POST EDITOR ───────────────────────────────────────────────────────────────
function PostEditor({ post, onSave, onDelete, onClose }) {
  const [form,setForm]=useState({...post});
  const [aiTopic,setAiTopic]=useState(""), [aiLoading,setAiLoading]=useState(false), [aiResp,setAiResp]=useState(""), [aiType,setAiType]=useState("");
  const set=(k,v)=>setForm(p=>({...p,[k]:v}));
  async function runAI(type){
    setAiLoading(true);setAiResp("");setAiType(type);
    try{
      const pn=PLATFORMS[form.platform].name;
      let prompt="";
      if(type==="mejorar"){if(!form.content){setAiResp("Escribe contenido primero.");setAiLoading(false);return;}prompt=`${AI_CTX}\n\nMejora este texto para ${pn}. Voz directa, profesional. Sin primera persona. Solo el texto mejorado:\n\n"${form.content}"`;}
      else if(type==="ideas"){prompt=`${AI_CTX}\n\nGenera 5 ideas de posts para ${pn}${aiTopic?` sobre: "${aiTopic}"`:""}. Lista numerada. Sin introduccion.`;}
      else if(type==="hashtags"){prompt=`${AI_CTX}\n\nSugiere 20 hashtags Instagram para: "${form.content||aiTopic||"retail tech liderazgo"}". 5 populares + 8 medianos + 7 niche. Solo hashtags separados por espacios.`;}
      else if(type==="adaptar"){if(!form.content){setAiResp("Escribe contenido primero.");setAiLoading(false);return;}prompt=`${AI_CTX}\n\nAdapta este contenido al formato de ${aiTopic||"LinkedIn"}. Solo el texto adaptado:\n\n"${form.content}"`;}
      const r=await callAI(prompt);setAiResp(r);
    }catch{setAiResp("Error al conectar con la IA.");}
    setAiLoading(false);
  }
  return(
    <div className="overlay">
      <div className="editor">
        <div className="ed-head"><div className="ed-head-title">{form.id?"Editar post":"Nuevo post"}</div><button className="close-btn" onClick={onClose}>x</button></div>
        <div className="ed-body">
          <div className="field"><div className="flabel">Plataforma</div><div className="plat-sel">{Object.entries(PLATFORMS).map(([k,p])=><button key={k} className={"psb"+(form.platform===k?" sel":"")} onClick={()=>set("platform",k)} style={form.platform===k?{background:p.bg,borderColor:p.color,color:p.color}:{}}><span>{p.icon}</span>{p.name}</button>)}</div></div>
          <div className="bt-row"><span className="bt-label">Mejores horas:</span>{(BEST_TIMES[form.platform]||[]).map((t,i)=><span key={i} className="bt-chip">{t}</span>)}</div>
          <div className="field"><div className="flabel">Titulo</div><input className="finput" value={form.title||""} onChange={e=>set("title",e.target.value)} placeholder="De que trata este post?"/></div>
          <div className="field"><div className="flabel">Contenido</div><textarea className="finput fta" value={form.content||""} onChange={e=>set("content",e.target.value)} placeholder="Escribe tu post aqui..."/></div>
          <div className="field"><div className="flabel">Estado</div><div className="stat-sel">{STATUSES.map(s=><button key={s.key} className={"ssb"+(form.status===s.key?" sel":"")} onClick={()=>set("status",s.key)} style={form.status===s.key?{background:s.bg,borderColor:s.color,color:s.color}:{}}>{s.label}</button>)}</div></div>
          <div className="frow">
            <div className="field"><div className="flabel">Fecha</div><input type="date" className="finput" value={form.scheduledDate||""} onChange={e=>set("scheduledDate",e.target.value)}/></div>
            <div className="field"><div className="flabel">Hora</div><input type="time" className="finput" value={form.scheduledTime||""} onChange={e=>set("scheduledTime",e.target.value)}/></div>
          </div>
          <div className="field"><div className="flabel">Hashtags</div><input className="finput" value={form.hashtags||""} onChange={e=>set("hashtags",e.target.value)} placeholder="#retailtech #womenintech ..."/></div>
          <div className="field"><div className="flabel">Notas internas</div><textarea className="finput" style={{minHeight:44}} value={form.notes||""} onChange={e=>set("notes",e.target.value)} placeholder="Referencias, links, contexto..."/></div>
          <div className="ai-panel">
            <div className="ai-title">Asistente IA</div>
            <input className="ai-input" value={aiTopic} onChange={e=>setAiTopic(e.target.value)} placeholder="Tema o contexto para la IA..."/>
            <div className="ai-btns">
              <button className="ai-btn" disabled={aiLoading} onClick={()=>runAI("ideas")}>{aiLoading&&aiType==="ideas"?<span className="spin"/>:"+"} Ideas</button>
              <button className="ai-btn" disabled={aiLoading} onClick={()=>runAI("mejorar")}>{aiLoading&&aiType==="mejorar"?<span className="spin"/>:"✨"} Mejorar</button>
              <button className="ai-btn" disabled={aiLoading} onClick={()=>runAI("hashtags")}>{aiLoading&&aiType==="hashtags"?<span className="spin"/>:"#"} Hashtags</button>
              <button className="ai-btn" disabled={aiLoading} onClick={()=>runAI("adaptar")}>{aiLoading&&aiType==="adaptar"?<span className="spin"/>:"↻"} Adaptar</button>
            </div>
            {aiLoading&&<div className="ai-loading"><span className="spin"/> Generando...</div>}
            {aiResp&&!aiLoading&&<div className="ai-resp">{aiResp}<div style={{marginTop:10,display:"flex",gap:6}}><button className="btn btn-p btn-xs" onClick={()=>{if(aiType==="hashtags")set("hashtags",aiResp);else set("content",aiResp);setAiResp("");}}>Usar texto</button><button className="btn btn-g btn-xs" onClick={()=>setAiResp("")}>Descartar</button></div></div>}
          </div>
        </div>
        <div className="ed-foot">
          {form.id&&<button className="btn btn-d btn-sm" onClick={()=>onDelete(form.id)}>Eliminar</button>}
          <div style={{flex:1}}/>
          <button className="btn btn-g" onClick={onClose}>Cancelar</button>
          <button className="btn btn-p" onClick={()=>onSave(form)}>{form.id?"Guardar cambios":"Crear post"}</button>
        </div>
      </div>
    </div>
  );
}

// ── APP ROOT ──────────────────────────────────────────────────────────────────
export default function App() {
  injectStyles();
  const [appReady,setAppReady]=useState(false);
  const [loadingMsg,setLoadingMsg]=useState("Conectando a Supabase...");
  const [posts,setPosts]=useState([]);
  const [ideas,setIdeas]=useState([]);
  const [metrics,setMetrics]=useState({});
  const [goals,setGoals]=useState({blog:2,linkedin:5,instagram:7,x:7,medium:2});
  const [profile,setProfile]=useState({name:"Adriana Rivas",website:"adrianarivas.tech"});
  const [view,setView]=useState("dashboard");
  const [pf,setPf]=useState("all");
  const [editing,setEditing]=useState(null);
  const [showEd,setShowEd]=useState(false);

  useEffect(()=>{
    (async()=>{
      try {
        setLoadingMsg("Cargando posts...");
        const loadedPosts = (await db.loadPosts()).map(p=>{
          if(p.status==="programado"&&p.scheduledDate){
            const dt=new Date(`${p.scheduledDate}T${p.scheduledTime||"00:00"}:00`);
            if(dt<=new Date()) return {...p,status:"publicado"};
          }
          return p;
        });
        setPosts(loadedPosts);

        setLoadingMsg("Cargando ideas...");
        setIdeas(await db.loadIdeas());

        setLoadingMsg("Cargando metricas...");
        setMetrics(await db.loadMetrics());

        setLoadingMsg("Cargando configuracion...");
        const g = await db.loadConfig("goals");
        const pr = await db.loadConfig("profile");
        if(g) setGoals(g);
        if(pr) setProfile(pr);

        setAppReady(true);
      } catch(e) {
        setLoadingMsg("Error: "+e.message);
      }
    })();
  },[]);

  useEffect(()=>{ if(appReady){ db.saveConfig("goals",goals); } },[goals,appReady]);
  useEffect(()=>{ if(appReady){ db.saveConfig("profile",profile); } },[profile,appReady]);
  useEffect(()=>{ if(appReady){ db.savePosts(posts); } },[posts,appReady]);
  useEffect(()=>{ if(appReady){ db.saveIdeas(ideas); } },[ideas,appReady]);
  useEffect(()=>{ if(appReady){ db.saveMetrics(metrics); } },[metrics,appReady]);

  function openNew(date){
    setEditing({id:null,platform:"linkedin",title:"",content:"",status:"borrador",scheduledDate:date||"",scheduledTime:"",hashtags:"",notes:""});
    setShowEd(true);
  }
  function openEdit(post){ setEditing({...post}); setShowEd(true); }

  async function handleSave(post){
    if(post.id){
      setPosts(prev=>prev.map(p=>p.id===post.id?post:p));
      db.upsertPost(post);
    } else {
      const newPost={...post,id:genId(),createdAt:new Date().toISOString()};
      setPosts(prev=>[...prev,newPost]);
      db.upsertPost(newPost);
    }
    setShowEd(false); setEditing(null);
  }

  function handleDelete(id){
    setPosts(prev=>prev.filter(p=>p.id!==id));
    db.deletePost(id);
    setShowEd(false); setEditing(null);
  }

  function addIdea(idea){
    setIdeas(prev=>[idea,...prev]);
    db.upsertIdea(idea);
  }

  function convertIdea(idea){
    setIdeas(prev=>prev.filter(i=>i.id!==idea.id));
    db.deleteIdea(idea.id);
    setEditing({id:null,platform:idea.platform!=="all"?idea.platform:"linkedin",title:"",content:idea.content,status:"borrador",scheduledDate:"",scheduledTime:"",hashtags:"",notes:""});
    setShowEd(true);
  }

  function deleteIdea(id){
    setIdeas(prev=>prev.filter(i=>i.id!==id));
    db.deleteIdea(id);
  }

  function handleUpdateMetric(weekKey, weekData){
    setMetrics(prev=>({...prev,[weekKey]:weekData}));
    db.upsertMetric(weekKey, weekData);
  }

  const filteredPosts=posts.filter(p=>pf==="all"||p.platform===pf);
  const nowStr=new Date().toISOString().slice(0,10);
  const tmrStr=new Date(Date.now()+86400000).toISOString().slice(0,10);
  const in2Str=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
  const n7Str=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  const alertCount=[
    posts.filter(p=>p.scheduledDate===nowStr&&p.status==="programado").length>0,
    posts.filter(p=>(p.scheduledDate===nowStr||p.scheduledDate===tmrStr)&&(p.status==="borrador"||p.status==="idea")).length>0,
    posts.filter(p=>p.scheduledDate>=nowStr&&p.scheduledDate<=in2Str&&p.status==="falta_imagen").length>0,
    posts.filter(p=>p.scheduledDate>=nowStr&&p.scheduledDate<=n7Str&&!p.content).length>0,
  ].filter(Boolean).length;

  if(!appReady) return(
    <div className="loading-screen">
      <div className="sb-dot" style={{width:40,height:40}}/>
      <div className="loading-title">ContentStudio</div>
      <div className="loading-sub">{loadingMsg}</div>
    </div>
  );

  return(
    <div className="app" style={{background:"#F9F8F6",color:"#1A1720",height:"100vh",overflow:"hidden",display:"flex"}}>
      <Sidebar view={view} setView={setView} pf={pf} setPf={setPf} onNew={()=>openNew()} postCount={posts.length} ideaCount={ideas.length} alertCount={alertCount}/>
      <div className="main" style={{background:"#F9F8F6"}}>
        {view==="dashboard"  && <Dashboard posts={filteredPosts} ideas={ideas} goals={goals} pf={pf} onEdit={openEdit} onNew={openNew}/>}
        {view==="estrategia" && <EstrategiaView/>}
        {view==="calendar"   && <CalendarView posts={filteredPosts} pf={pf} onNew={openNew} onEdit={openEdit}/>}
        {view==="posts"      && <PostsView posts={filteredPosts} pf={pf} onEdit={openEdit} onNew={()=>openNew()}/>}
        {view==="ideas"      && <IdeasView ideas={ideas} onAdd={addIdea} onConvert={convertIdea} onDelete={deleteIdea}/>}
        {view==="metrics"    && <MetricsView metrics={metrics} onUpdateMetric={handleUpdateMetric}/>}
        {view==="settings"   && <Settings goals={goals} setGoals={setGoals} profile={profile} setProfile={setProfile}/>}
      </div>
      {showEd&&editing&&<PostEditor post={editing} onSave={handleSave} onDelete={handleDelete} onClose={()=>{setShowEd(false);setEditing(null);}}/>}
    </div>
  );
}
