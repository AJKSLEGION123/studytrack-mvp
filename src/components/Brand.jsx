import { Link } from "../hooks/useRoute.jsx";
import { LogoIcon } from "./Icons.jsx";

export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="brand">
      <span className="brand-mark">
        <LogoIcon size={18} />
      </span>
      StudyTrack
    </Link>
  );
}
