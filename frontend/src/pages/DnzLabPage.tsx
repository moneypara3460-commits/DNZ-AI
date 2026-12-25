import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { answer, gemmaState } from '../lib/brain';
import { useBack } from '../components/PhoneHud';
import { LAB_ROLES, readExperiment, runLocalLab, type LabReport } from '../lib/dnzLab';

export function DnzLabPage() {
  const navigate = useNavigate();
  const [goal, setGoal] = useState('');
  const [reports, setReports] = useState<LabReport[]>([]);
  const [status, setStatus] = useState('Hazır');
  const [busy, setBusy] = useState(false);
  const [importText, setImportText] = useState('');
  const [experiment, setExperiment] = useState<{ score: number; cases: number } | null>(null);
  const [importError, setImportError] = useState('');
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const leave = () => { active.current?.abort(); navigate('/', { replace: true }); };
  useBack(true, leave);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current?.abort(); };
  }, []);

  const start = async () => {
    if (active.current || !goal.trim()) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setReports([]);
    setStatus('Yerel model kontrol ediliyor…');
    const timeout = window.setTimeout(() => controller.abort(), 180000);
    try {
      const state = await gemmaState();
      controller.signal.throwIfAborted();
      if (state.state !== 'ready' || state.lowMemory) {
        throw new Error('Gemma hazır değil veya bellek yetersiz. Ayarlardan yerel modeli kontrol et.');
      }
      setStatus('Üç rol sırayla rapor hazırlıyor…');
      await runLocalLab(
        goal,
        (messages, signal) => answer({ name: 'Gemma' }, messages, null, signal),
        controller.signal,
        report => { if (mounted.current) setReports(old => [...old, report]); },
      );
      if (mounted.current) setStatus('İnsan incelemesi bekleniyor. Değişiklik uygulanmadı.');
    } catch (error) {
      if (mounted.current) {
        setStatus(controller.signal.aborted ? 'Deney durduruldu.' : error instanceof Error ? error.message : 'Model hatası.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (active.current === controller) active.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  const inspect = () => {
    setExperiment(null);
    setImportError('');
    try { setExperiment(readExperiment(importText)); }
    catch { setImportError('Geçerli DNZ Türkçe deney JSON kaydını yapıştır.'); }
  };

  return (
    <main className="min-h-dvh overflow-y-auto bg-zinc-950 text-zinc-100 px-4 pb-8 pt-10" style={{ minHeight: '100dvh', height: '100dvh', paddingTop: 'max(40px, env(safe-area-inset-top))', paddingBottom: 'max(32px, env(safe-area-inset-bottom))' }}>
      <div className="mx-auto max-w-xl space-y-5">
        <header className="flex items-center justify-between">
          <div><p className="text-xs text-cyan-300">DNZ AI • v0.6</p><h1 className="text-2xl font-semibold">LAB Kontrol Merkezi</h1></div>
          <button className="rounded-lg border border-zinc-600 px-3 py-2" onClick={leave}>Geri</button>
        </header>
        <section className="space-y-3 rounded-xl border border-zinc-700 bg-zinc-900 p-4">
          <h2 className="font-semibold">Yeni görev</h2>
          <p className="text-sm text-zinc-300">Model: Gemma (cihaz içi). Üç rol aynı modeli kullanır; bulut veya ücretli modele geçilmez. Yalnızca metin önerileri üretilir.</p>
          <label htmlFor="lab-goal" className="text-sm">Görev</label>
          <textarea id="lab-goal" rows={4} maxLength={1000} value={goal} disabled={busy} onChange={e => setGoal(e.target.value)} placeholder="Örneğin: Türkçe yanıt kalitesini nasıl değerlendiririz?" className="w-full rounded-lg border border-zinc-600 bg-zinc-950 p-3" />
          <div className="flex gap-2">
            <button disabled={busy || !goal.trim()} onClick={() => void start()} className="rounded-lg bg-cyan-300 px-4 py-3 font-semibold text-zinc-950 disabled:opacity-40">Yerel deneyi başlat</button>
            <button disabled={!busy} onClick={() => active.current?.abort()} className="rounded-lg border border-zinc-600 px-4 py-3 disabled:opacity-40">Durdur</button>
          </div>
          <p role="status" className="text-sm text-cyan-200">{status}</p>
        </section>
        <section className="space-y-3">
          <h2 className="font-semibold">Rol raporları</h2>
          {LAB_ROLES.map(role => <article key={role.id} className="rounded-xl border border-zinc-700 p-4">
            <h3 className="font-semibold">{role.label}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-zinc-300">{reports.find(r => r.role === role.id)?.report ?? 'Henüz rapor yok.'}</p>
          </article>)}
        </section>
        <section className="space-y-3 rounded-xl border border-zinc-700 p-4">
          <h2 className="font-semibold">Türkçe deney raporu</h2>
          <p className="text-sm text-zinc-300">Önceden alınan JSON raporunu yapıştır. Kaynağı doğrulanmaz; yalnızca bildirilen vaka puanları hesaplanır.</p>
          <textarea aria-label="Deney JSON" rows={4} maxLength={100000} value={importText} onChange={e => { setImportText(e.target.value); setExperiment(null); setImportError(''); }} className="w-full rounded-lg border border-zinc-600 bg-zinc-950 p-3" />
          <button onClick={inspect} disabled={!importText.trim()} className="rounded-lg border border-zinc-600 px-3 py-2 disabled:opacity-40">Raporu incele</button>
          {importError && <p role="alert" className="text-sm text-red-300">{importError}</p>}
          {experiment && <p role="status">Bildirilen puan: %{experiment.score * 100} • {experiment.cases} vaka • Doğrulanmadı</p>}
        </section>
        <p className="text-xs text-zinc-400">Otomatik güncelleme, kod çalıştırma veya yeni izin yok. Raporlar bu ekranda geçici tutulur.</p>
      </div>
    </main>
  );
}
