import { useEffect, useState } from 'react';
import { airReply, simulateAir, type SimAction, type SimState } from '../lib/dnz-air';

export function DnzAirPanel({close}:{close:()=>void}) {
  const [state,setState]=useState<SimState>('grounded');
  const [note,setNote]=useState('Bağlantı henüz kontrol edilmedi.');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const stop=()=>{if(document.hidden)setState('stopped');};
    document.addEventListener('visibilitychange',stop);
    return ()=>document.removeEventListener('visibilitychange',stop);
  },[]);
  const check=async(kind:'status'|'wifi')=>{
    setBusy(true);
    try {setNote(await airReply(kind));} finally {setBusy(false);}
  };
  const move=(action:SimAction)=>setState(s=>simulateAir(s,action));
  const label={grounded:'Yerde',hovering:'Sanal havada',stopped:'Durduruldu'}[state];
  return <section role="dialog" aria-label="DNZ AIR simülasyon laboratuvarı" style={{position:'absolute',inset:'9% 4% 9%',zIndex:12,background:'#101d29',color:'#f2ffff',border:'1px solid #426473',borderRadius:18,padding:16,overflowY:'auto',display:'flex',flexDirection:'column',gap:12}}>
    <header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong>DNZ AIR · CX007</strong><button className="ph-tool" onClick={close}>Kapat</button></header>
    <strong style={{color:'#ffce79'}}>GERÇEK UÇUŞ KİLİTLİ</strong>
    <p>Simülasyon modu. Drone'a hiçbir uçuş paketi gönderilmez. Wi-Fi durumu, drone bağlantısının kanıtı değildir.</p>
    <svg viewBox="0 0 280 130" role="img" aria-label="Sanal drone şeması" style={{width:'100%',maxHeight:180}}>
      <g transform={'translate(140 '+(state==='hovering'?43:72)+')'} stroke="#82e7d5" fill="#18313d" strokeWidth="4">
        <path d="M-15 -8L-82 -30 M15 -8L82 -30 M-15 8L-82 30 M15 8L82 30"/>
        {[-82,82].flatMap(x=>[-30,30].map(y=><ellipse key={x+','+y} cx={x} cy={y} rx={24} ry={9}/>))}
        <rect x={-25} y={-18} width={50} height={36} rx={8}/>
      </g><path d="M24 114H256" stroke="#45606d" strokeDasharray="5 5"/>
    </svg>
    <p role="status">Sanal uçuş: {label}</p>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button className="ph-tool" disabled={state!=='grounded'} onClick={()=>move('takeoff')}>Sanal kalkış</button>
      <button className="ph-tool" disabled={state!=='hovering'} onClick={()=>move('land')}>Sanal iniş</button>
      <button className="ph-tool" onClick={()=>move('stop')}>Simülasyonu durdur</button>
      <button className="ph-tool" onClick={()=>move('reset')}>Sıfırla</button>
    </div>
    <hr/><strong>Telefon bağlantısı</strong>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="ph-tool" disabled={busy} onClick={()=>void check('status')}>Wi-Fi durumunu oku</button><button className="ph-tool" disabled={busy} onClick={()=>void check('wifi')}>Wi-Fi ayarları</button></div>
    <p role="status">{note}</p>
    <p>Kamera akışı, batarya telemetrisi ve gerçek kontrol protokolü doğrulanmadı. Kamera görüntüsü taklit edilmez.</p>
  </section>;
}
