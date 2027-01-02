import { Header } from "../ui/header";

export default function ProfileLayout({ children }: LayoutProps<"/profile">) {
  return (
    <>
      <Header current="/profile" />
      {children}
    </>
  );
}
