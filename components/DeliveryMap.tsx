// components/DeliveryMap.tsx
import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window { ymaps: any }
}

type Zone = { name?: string; polygon: [number, number][] };
type Props = {
  address?: string;
  zones?: Zone[];
  zonesUrl?: string; // если надо подгрузить из /public
  height?: number;   // px
};

function loadYMaps(apiKey?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return resolve();
    if ((window as any).ymaps?.ready) return window.ymaps.ready(() => resolve());
    const s = document.createElement('script');
    const key = apiKey ? `&apikey=${encodeURIComponent(apiKey)}` : '';
    s.src = `https://api-maps.yandex.ru/2.1/?lang=ru_RU${key}`;
    s.async = true;
    s.onload = () => window.ymaps.ready(() => resolve());
    s.onerror = () => reject(new Error('Не удалось загрузить Яндекс.Карты'));
    document.head.appendChild(s);
  });
}

export default function DeliveryMap({ address, zones, zonesUrl, height = 260 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string|null>(null);

  useEffect(() => {
    let map: any, zoneObjs: any[] = [], placemark: any;
    let destroyed = false;

    (async () => {
      try {
        if (typeof window === 'undefined' || !ref.current) return;

        // подгрузим зоны при необходимости
        let z: Zone[] = zones || [];
        if (!z.length && zonesUrl) {
          try {
            const r = await fetch(zonesUrl);
            z = await r.json();
          } catch {
            // ignore
          }
        }

        const key = process.env.NEXT_PUBLIC_YANDEX_MAPS_API_KEY;
        await loadYMaps(key);

        if (destroyed || !ref.current) return;

        const ym = window.ymaps;
        map = new ym.Map(ref.current, { center: [55.751244, 37.618423], zoom: 10, controls: ['zoomControl'] });

        // полигоны зон
        if (Array.isArray(z)) {
          const bounds: number[][] = [];
          zoneObjs = z.map((zone) => {
            const poly = new ym.Polygon([zone.polygon], { hintContent: zone.name || 'Зона доставки' }, {
              fillColor: '#00A1FF33',
              strokeColor: '#0080FF',
              strokeWidth: 2,
            });
            map.geoObjects.add(poly);
            zone.polygon.forEach(([lat, lng]) => bounds.push([lat, lng]));
            return poly;
          });
          if (bounds.length) {
            const b = ym.util.bounds.fromPoints(bounds);
            map.setBounds(b, { checkZoomRange: true, zoomMargin: 20 });
          }
        }

        // метка адреса (если есть ключ и address)
        if (address && key) {
          const res = await ym.geocode(address);
          const first = res.geoObjects.get(0);
          if (first) {
            const coords = first.geometry.getCoordinates();
            placemark = new ym.Placemark(coords, { balloonContent: address }, { preset: 'islands#redDotIcon' });
            map.geoObjects.add(placemark);
            map.setCenter(coords, 14);
          }
        }
      } catch (e:any) {
        setErr(e?.message || 'Не удалось отобразить карту');
      }
    })();

    return () => {
      destroyed = true;
      try { zoneObjs.forEach(z => z && map?.geoObjects?.remove(z)); } catch {}
      try { if (map) map.destroy(); } catch {}
    };
  }, [address, zones, zonesUrl]);

  return (
    <div>
      {!process.env.NEXT_PUBLIC_YANDEX_MAPS_API_KEY && (
        <div className="text-xs text-gray-500 mb-1">
          Для отображения карты укажите <code>NEXT_PUBLIC_YANDEX_MAPS_API_KEY</code> в .env
        </div>
      )}
      {err && <div className="text-xs text-red-600 mb-1">{err}</div>}
      <div ref={ref} style={{ width: '100%', height }} className="rounded border" />
    </div>
  );
}
