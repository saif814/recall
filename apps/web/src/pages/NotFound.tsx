import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <h1 className="font-serif text-4xl">Nothing here</h1>
        <p className="mt-2 text-muted">That page doesn’t exist, or it was removed.</p>
        <Link to="/" className="btn btn-primary mt-6">
          Back to Recall
        </Link>
      </div>
    </div>
  );
}
