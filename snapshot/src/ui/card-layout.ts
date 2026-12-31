/** Shared expanded-card structure used by the live UI and PNG export. */
export const CARD_MARKUP = '<div class="atlas-card-top"><div><div class="atlas-clock-line"><button type="button" class="atlas-time" aria-haspopup="dialog"><span></span><small></small></button></div><div class="atlas-home"></div><div class="atlas-work-status" hidden></div><div class="atlas-solar-anchor"></div><div class="atlas-meeting-end" hidden></div></div><div class="atlas-city"><h2></h2><div class="atlas-date"><span class="atlas-date-text"></span><span class="atlas-day-relation" hidden></span></div><div class="atlas-offset"></div><div class="atlas-city-note"></div><div class="atlas-city-contacts"></div><div class="atlas-clock-change" hidden></div></div></div><div class="atlas-card-actions"><span class="atlas-landmark"></span></div>';

export function renderLandmark(landmark: HTMLElement, landmarkText: string) {
  const parts = landmarkText
    .split(/\s*[·•]\s*|\s+\.\s+/)
    .map((v) => v.trim())
    .filter(Boolean);
  const label = parts.join(" · ");
  landmark.title = label;
  landmark.textContent = label;
}
