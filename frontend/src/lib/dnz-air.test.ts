import { describe, expect, it, vi } from 'vitest';
const { invokeMock } = vi.hoisted(() => ({invokeMock:vi.fn()}));
vi.mock('@tauri-apps/api/core',()=>({invoke:invokeMock}));
import { AIR_HARDWARE_LOCK, airReply, parseAir, simulateAir } from './dnz-air';

describe('DNZ AIR CX007 lab',()=>{
  it('never enables hardware',()=>expect(AIR_HARDWARE_LOCK).toBe(true));
  it('parses only scoped air requests',()=>{
    expect(parseAir('DNZ AIR durum')).toBe('status');
    expect(parseAir('DNZ AİR DURUM')).toBe('status');
    expect(parseAir('DNZ AIR WI-FI AYARLARINI AÇ')).toBe('wifi');
    expect(parseAir('DNZ  AIR wifi ayarları')).toBe('wifi');
    expect(parseAir('Drone Wi-Fi ayarlarını aç')).toBe('wifi');
    expect(parseAir('drone kalk')).toBe('blocked');
    expect(parseAir('DNZ AIR motorları çalıştır')).toBe('blocked');
    expect(parseAir('telefonun ışığını aç')).toBeNull();
    expect(parseAir('DRONE WIFI AYARLARI')).toBe('wifi');
    expect(parseAir('DNZ AIR WI-FI ayarlarını aç!')).toBe('wifi');
    expect(parseAir('DNZ AIR')).toBe('status');
    expect(parseAir('drone wifi ayarlarını aç ve kalk')).toBe('blocked');
  });
  it('stopped simulation needs explicit reset',()=>{
    expect(simulateAir('grounded','takeoff')).toBe('hovering');
    expect(simulateAir('hovering','land')).toBe('grounded');
    expect(simulateAir('hovering','stop')).toBe('stopped');
    expect(simulateAir('stopped','takeoff')).toBe('stopped');
    expect(simulateAir('stopped','reset')).toBe('grounded');
  });
  it('blocked commands never invoke Android',async()=>{
    invokeMock.mockClear();
    expect(await airReply('blocked')).toContain('kilitli');
    expect(invokeMock).not.toHaveBeenCalled();
  });
  it('status only invokes read-only diagnostics',async()=>{
    invokeMock.mockResolvedValueOnce({said:'Wi-Fi var; drone doğrulanmadı.'});
    expect(await airReply('status')).toContain('doğrulanmadı');
    expect(invokeMock).toHaveBeenLastCalledWith('plugin:ultroncommand|run',{action:'airstatus',lang:'tr-TR'});
  });
  it('reports failed diagnostics without claiming connection',async()=>{
    invokeMock.mockRejectedValueOnce(new Error('offline'));
    expect(await airReply('status')).toContain('alınamadı');
  });
});
