/**
 * Ícone do jogo carregado direto da Stardew Valley Wiki (arte © ConcernedApe).
 * Some quando a opção "Imagens do jogo" está desligada ou a imagem não carrega.
 */
import { useEffect, useState } from "react";
import { useAppState } from "../db/AppState.tsx";

export function GameIcon({ src, size = 24, className = "" }: { src: string | null | undefined; size?: number; className?: string }) {
  const { settings } = useAppState();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed || settings.showImages === false) return null;
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`shrink-0 object-contain [image-rendering:pixelated] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
