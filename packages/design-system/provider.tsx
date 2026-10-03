import { LinkProvider } from "@cloudflare/kumo/utils";
import { createContext, forwardRef, useContext } from "react";

export type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
export type LinkComponent = React.ForwardRefExoticComponent<React.AnchorHTMLAttributes<HTMLAnchorElement> & React.RefAttributes<HTMLAnchorElement>>;

interface DesignSystem {
  link: LinkComponent;
  navigate: (href: string) => void;
}

const DefaultLink: LinkComponent = forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement>>(function DefaultLink(props, ref) {
  return <a ref={ref} {...props} />;
});

const Context = createContext<DesignSystem>({
  link: DefaultLink,
  navigate: (href) => window.location.assign(href),
});

export function DesignSystemProvider({ link, navigate, children }: DesignSystem & { children: React.ReactNode }) {
  return (
    <Context.Provider value={{ link, navigate }}>
      <LinkProvider component={link}>{children}</LinkProvider>
    </Context.Provider>
  );
}

export function Link(props: LinkProps) {
  const Component = useContext(Context).link;
  return <Component {...props} />;
}

export function useNavigate(): (href: string) => void {
  return useContext(Context).navigate;
}
