import type { Me } from '../api/contracts';
export interface WorkspaceViewProps {
  me: Me;
  logout: () => void;
  demo: boolean;
}
