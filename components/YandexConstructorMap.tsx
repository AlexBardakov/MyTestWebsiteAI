// components/YandexConstructorMap.tsx
import React, { useEffect, useRef } from 'react';

type Props = {
  constructorId?: string; // если не передан, возьмём из .env
  height?: number;        // px
  allowScroll?: boolean;
};

export default function YandexConstructorMap({
  constructorId = (process.env.NEXT_PUBLIC_YANDEX_CONSTRUCTOR_ID as string),
  height = 260,
  allowScroll = true,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = '';
    if (!constructorId) return;

    const script = document.createElement('script');
    const params = new URLSearchParams({
      um: `constructor:${constructorId}`,
      width: '100%',
      height: '100%',
      lang: 'ru_RU',
      scroll: allowScroll ? 'true' : 'false',
    });
    script.src = `https://api-maps.yandex.ru/services/constructor/1.0/js/?${params.toString()}`;
    script.async = true;
    el.appendChild(script);

    return () => { el.innerHTML = ''; };
  }, [constructorId, allowScroll]);

  if (!constructorId) {
    return (
      <div className="text-xs text-gray-500">
        Укажите <code>NEXT_PUBLIC_YANDEX_CONSTRUCTOR_ID</code> в файле <code>.env</code>, чтобы отобразить карту.
      </div>
    );
  }

  return <div ref={ref} style={{ width: '100%', height }} className="rounded border overflow-hidden" />;
}
