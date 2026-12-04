import { Body } from '../ui/hw/basic';

export function Stub({ name }: { name: string }) {
  return <Body><div className="title">{name}</div></Body>;
}
