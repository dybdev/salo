import Link from "next/link";
import { saloMark } from "../../../mobile/src/theme/salo-mark";

export function Wordmark() {
  return (
    <Link className="wordmark" href="/" aria-label="Salo home">
      <svg className="brand-mark" viewBox={saloMark.viewBox} fill="currentColor" aria-hidden="true">
        {saloMark.paths.map((path) => <path key={path} d={path} />)}
      </svg>
      salo
    </Link>
  );
}
