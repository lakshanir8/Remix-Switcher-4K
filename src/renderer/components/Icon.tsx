import { ICON } from '../art';
export const Icon = ({ n, className = '' }: { n: string; className?: string }) => <span className={'ic ' + className} aria-hidden dangerouslySetInnerHTML={{ __html: ICON[n] || '' }} />;
