// The pinned projects in one row of large cards. The only file that imports Swiper.
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { A11y, Mousewheel } from "swiper/modules";
import { Swiper, SwiperSlide, type SwiperClass } from "swiper/react";
import "swiper/css";
import type { ProjectView } from "../../../shared/projects/view";
import { IconButton } from "../../components/common/IconButton";
import { SectionHead } from "../../components/common/SectionHead";
import { prefersReducedMotion } from "../../utils/reducedMotion";
import { ProjectCard, type CardActions } from "./ProjectCard";
import "./pinnedSlider.css";

const MODULES = [A11y, Mousewheel];
const GAP = 16; // --sp-4
const SPEED_MS = 300;
const MOUSEWHEEL = { forceToAxis: true, releaseOnEdges: true };
// Empty values turn these off, so the slides stay plain list items and the list is not a live region.
const A11Y = { slideRole: "", slideLabelMessage: "", wrapperLiveRegion: false };

interface Props {
  projects: readonly ProjectView[];
  now: number;
  actions: CardActions;
  /** Open tasks per project id. */
  openTasks?: ReadonlyMap<string, number>;
  /** A project to bring into view and mark. */
  selected?: string | null;
  /** Content before the previous and next buttons. */
  end?: ReactNode;
}

/** `locked` = every card fits, so there is nothing to slide. */
const UNMEASURED = { locked: true, atStart: true, atEnd: true };

export function PinnedSlider({ projects, now, actions, openTasks, selected = null, end }: Props) {
  const swiperRef = useRef<SwiperClass | null>(null);
  const [edges, setEdges] = useState(UNMEASURED);
  const sync = useCallback((s: SwiperClass) => {
    const next = { locked: s.isLocked, atStart: s.isBeginning, atEnd: s.isEnd };
    setEdges((e) => (e.locked === next.locked && e.atStart === next.atStart && e.atEnd === next.atEnd ? e : next));
  }, []);
  const any = projects.length > 0;

  // Swiper has mounted by now (child layout effects run first), and the parent focuses the card later.
  useLayoutEffect(() => {
    const swiper = swiperRef.current;
    const index = projects.findIndex((p) => p.id === selected);
    if (index >= 0 && swiper && !swiper.destroyed) swiper.slideTo(index, 0);
    // Not on `projects`: a pin or a rescan must not pull the row back to the selected card.
  }, [selected, any]);

  if (!any) return null;

  return (
    <section className="projects-pinned" aria-label="Pinned">
      <SectionHead title="Pinned" end={
        <div className="projects-pinned-end">
          {end}
          {!edges.locked && (
            <div className="projects-pinned-nav">
              <IconButton icon="chevron-left" label="Previous pinned projects" aria-disabled={edges.atStart}
                onClick={() => { if (!edges.atStart) swiperRef.current?.slidePrev(); }} />
              <IconButton icon="chevron-right" label="Next pinned projects" aria-disabled={edges.atEnd}
                onClick={() => { if (!edges.atEnd) swiperRef.current?.slideNext(); }} />
            </div>
          )}
        </div>
      } />
      <Swiper
        className="projects-pinned-swiper" wrapperTag="ul" modules={MODULES} slidesPerView="auto" spaceBetween={GAP}
        mousewheel={MOUSEWHEEL} a11y={A11Y} speed={prefersReducedMotion() ? 0 : SPEED_MS}
        onSwiper={(s) => { swiperRef.current = s; }}
        // Swiper has no prop for the wrapper's attributes.
        onAfterInit={(s) => { s.wrapperEl.setAttribute("aria-label", "Pinned projects"); sync(s); }}
        onSlideChange={sync} onProgress={sync} onToEdge={sync} onFromEdge={sync} onLock={sync} onUnlock={sync}
        onResize={sync} onSlidesUpdated={sync} onUpdate={sync}
      >
        {projects.map((p) => (
          <SwiperSlide key={p.id} tag="li">
            <ProjectCard as="div" size="lg" project={p} selected={p.id === selected} now={now} actions={actions}
              openTasks={openTasks?.get(p.id)} />
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
