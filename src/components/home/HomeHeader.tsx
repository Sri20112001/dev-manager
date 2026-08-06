import { Link } from "react-router-dom";
import { Workflow } from "../ui/icons";

export default function HomeHeader() {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h1 className="font-headline-md text-headline-md text-on-surface font-semibold tracking-tight">Dashboard</h1>
        <p className="font-body-sm text-body-sm text-on-surface-variant">Overview of your development environment</p>
      </div>
      <Link
        to="/project"
        className="flex items-center gap-1.5 bg-primary-container text-on-primary-container font-label-caps text-xs px-md py-sm rounded-lg hover:brightness-110 active:scale-95 transition-all"
      >
        <Workflow className="w-4 h-4" />
        Manage Projects
      </Link>
    </div>
  );
}
