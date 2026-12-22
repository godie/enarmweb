import { useEffect, useRef } from 'react';
import { Sidenav } from "@materializecss/materialize";

const DEFAULT_OPTIONS = {};

const CustomSideNav = ({
  id,
  children, // Expect <li> elements, typically CustomSideNavItem
  className = '',
  options = DEFAULT_OPTIONS, // To pass to M.Sidenav.init
  ...props
}) => {
  const sidenavRef = useRef(null);

  useEffect(() => {
    let instance = null;
    if (sidenavRef.current && Sidenav && Sidenav.init) {
      instance = Sidenav.init(sidenavRef.current, options);
    }
    return () => {
      if (instance && instance.destroy) {
        instance.destroy();
      }
    };
  }, [id, options]); // Re-initialize if ID or options change

  const sideNavClasses = `sidenav ${className}`.trim();

  return (
    <ul ref={sidenavRef} id={id} className={sideNavClasses} {...props}>
      {children}
    </ul>
  );
};

export default CustomSideNav;
