import { Loader2 } from 'lucide-react';

const LoadingSpinner = ({ text = 'Loading…', className = '' }) => (
  <div role="status" className={`flex items-center justify-center gap-2 ${className}`}>
    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
    <span>{text}</span>
  </div>
);

export default LoadingSpinner;
