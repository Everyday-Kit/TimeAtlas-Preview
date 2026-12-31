import meeting from "./templates/meeting.html?raw";
import share from "./templates/share.html?raw";
import profile from "./templates/profile.html?raw";
import reset from "./templates/reset.html?raw";
export const html = meeting + share + profile + reset;
export { mountProfiles } from "./profiles";
