import { useSpotUiState } from "@/utils/spotStore";
import { useNowPlaying } from "@/contexts/NowPlayingContext";
import { SongTitleMarquee } from "@/components/SongTitleMarquee";
import { usePlayer } from "@/contexts/PlayerContext";
import { useFavoritesContext } from "@/contexts/FavoritesContext";
import { useTranslation } from "@/contexts/LanguageContext";
import { useRef, useEffect, useState } from "react";
import { Heart, Loader2, Cast, Music2 } from "lucide-react";
import { AudioVisualizer } from "@/components/AudioVisualizer";
import { sanitizeStationLogo } from "@/utils/stationLogo";
const stationPlaceholder = "/station-sphere.webp";

const MARQUEE_SPEED = 40; // pixels per second — constant speed

export function MiniPlayer() {
  const { currentStation, isPlaying, isBuffering, togglePlay, openFullScreen, isCasting, castDeviceName } = usePlayer();
  const { isFavorite, toggleFavorite } = useFavoritesContext();
  const { t } = useTranslation();
  const { spotPlaying } = useSpotUiState();
  const { song } = useNowPlaying();
  const displayName = spotPlaying ? t("spot.nowPlaying") : currentStation?.name ?? "";
  const textContainerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [needsMarquee, setNeedsMarquee] = useState(false);
  const [marqueeDuration, setMarqueeDuration] = useState(10);

  useEffect(() => {
    const container = textContainerRef.current;
    if (!container) return;
    const check = () => {
      if (measureRef.current && container) {
        const textWidth = measureRef.current.scrollWidth;
        const containerWidth = container.clientWidth;
        const overflow = textWidth > containerWidth;
        setNeedsMarquee(overflow);
        if (overflow) {
          setMarqueeDuration(textWidth / MARQUEE_SPEED);
        }
      }
    };
    const observer = new ResizeObserver(check);
    observer.observe(container);
    check();
    return () => {
      observer.disconnect();
    };
  }, [displayName]);

  if (!currentStation) return null;

  const fav = isFavorite(currentStation.id);
  const safeLogo = sanitizeStationLogo(currentStation.logo);

  return (
    <div
      className="fixed left-0 right-0 z-30 flex items-center gap-3 px-4 py-2 bg-secondary/80 backdrop-blur-lg border-t border-border cursor-pointer lg:hidden"
      style={{ bottom: 'calc(56px + env(safe-area-inset-bottom, 0px))' }}
      onClick={openFullScreen}
    >
      <div className="w-10 h-10 rounded-md bg-accent flex items-center justify-center overflow-hidden flex-shrink-0" style={{ boxShadow: '0 4px 15px -3px hsla(250, 80%, 50%, 0.4), 0 2px 8px -2px hsla(220, 90%, 60%, 0.25)' }}>
        {safeLogo ? (
          <img src={safeLogo.replace('http://', 'https://')} alt={currentStation.name} loading="lazy" className="w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).src = stationPlaceholder; }} />
        ) : (
          <img src={stationPlaceholder} alt={currentStation.name} className="w-full h-full object-cover" />
        )}
      </div>
      {/* Visualizer between artwork and text */}
      {isPlaying && <AudioVisualizer size="medium" />}
      {/* Text zone */}
      <div className="flex-1 min-w-0">
        {/* Hidden measurer */}
        <span ref={measureRef} className="text-lg font-heading font-bold whitespace-nowrap absolute invisible pointer-events-none">{displayName}</span>
        <div ref={textContainerRef} className="overflow-hidden">
          <p
            className={`text-lg font-heading font-bold bg-gradient-to-r from-[hsl(220,90%,60%)] to-[hsl(280,80%,60%)] bg-clip-text text-transparent whitespace-nowrap ${needsMarquee ? "w-fit animate-marquee" : ""}`}
            style={needsMarquee ? { animationDuration: `${marqueeDuration}s` } : undefined}
          >
            {needsMarquee
              ? <>{displayName}&nbsp;&nbsp;&nbsp;•&nbsp;&nbsp;&nbsp;{displayName}&nbsp;&nbsp;&nbsp;•&nbsp;&nbsp;&nbsp;</>
              : displayName
            }
          </p>
        </div>
        <p className="text-xs text-muted-foreground truncate flex items-center gap-1 min-w-0">
          {isCasting && (
            <>
              <Cast className="w-3 h-3 text-primary" />
              <span className="text-primary font-medium">{castDeviceName || 'Cast'}</span>
              <span>•</span>
            </>
          )}
          {song ? (
            <span key={song.display} data-testid="mini-player-song" className="flex flex-1 items-center gap-1 min-w-0 text-foreground/80">
              <Music2 className="w-3 h-3 shrink-0 text-primary" />
              <SongTitleMarquee text={song.display} />
            </span>
          ) : (
            currentStation.tags.length > 0 ? currentStation.tags.slice(0, 2).join(' • ') : ''
          )}
        </p>
      </div>
      <button
        onClick={e => { e.stopPropagation(); toggleFavorite(currentStation); }}
        aria-label={fav ? t("aria.removeFavorite") : t("aria.addFavorite")}
        className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
      >
        <Heart className={`w-4 h-4 ${fav ? "fill-[hsl(280,80%,60%)] text-[hsl(280,80%,60%)]" : ""}`} />
      </button>
      <button
        onClick={e => { e.stopPropagation(); togglePlay(); }}
        data-umami-event="play-clicked"
        aria-label={isPlaying ? t("aria.pause") : t("aria.play")}
        className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${isPlaying ? "animate-play-breathe" : ""}`}
      >
        <img src={isPlaying ? "/player-pause.png" : "/player-play.webp"} alt="" aria-hidden="true" className="w-full h-full object-contain rounded-full" draggable={false} />
        {isBuffering && <Loader2 className="absolute w-5 h-5 animate-spin text-white" />}
      </button>
    </div>
  );
}
