/** Shared expanded-card structure used by the live UI and PNG export. */
export const CARD_MARKUP = '<div class="atlas-card-top"><div><div class="atlas-clock-line"><div class="atlas-time"><span></span><small></small></div></div><div class="atlas-home"></div><div class="atlas-work-status" hidden></div><div class="atlas-meeting-end" hidden></div></div><div class="atlas-city"><h2></h2><div class="atlas-date"><span class="atlas-date-text"></span><span class="atlas-day-relation" hidden></span></div><div class="atlas-offset"></div><div class="atlas-city-note"></div><div class="atlas-city-contacts"></div><div class="atlas-clock-change" hidden></div></div></div><div class="atlas-card-actions"><span class="atlas-landmark"></span><div class="atlas-action-group"><button type="button" class="edit"></button><button type="button" class="modify"></button></div></div>';

export function renderLandmark(landmark: HTMLElement, landmarkText: string) {
  const parts = landmarkText
    .split(/\s*[·•]\s*|\s+\.\s+/)
    .map((v) => v.trim())
    .filter(Boolean);
  landmark.title = landmarkText;
  landmark.classList.toggle("has-parts", parts.length > 1);
  if (parts.length > 1) {
    const children = parts.slice(0, 2).map((part) => {
      const line = document.createElement("span");
      line.className = "atlas-landmark-part";
      line.textContent = part;
      return line;
    });
    landmark.replaceChildren(...children);
  } else landmark.textContent = landmarkText;
}
