import React, { useEffect, useState } from 'react';

interface PageLayoutProps {
  header?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export const PageLayout: React.FC<PageLayoutProps> = ({ header, children, className = '', headerClassName = '' }) => {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const main = document.querySelector('main');
    if (!main) return;
    const handleScroll = () => setIsScrolled(main.scrollTop > 10);
    handleScroll();
    main.addEventListener('scroll', handleScroll, { passive: true });
    return () => main.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className={`space-y-6 animate-fade-in pb-20 ${className}`}>
      {header && (
        <div 
          className={`sticky top-[-16px] md:top-[-32px] z-20 pt-4 md:pt-8 pb-4 -mt-4 md:-mt-8 -mx-4 md:-mx-8 px-4 md:px-8 transition-all duration-200 bg-[#f9fafb] ${isScrolled ? 'shadow-sm border-b border-gray-200' : 'border-b border-transparent'} ${headerClassName}`}
        >
          {header}
        </div>
      )}
      {children}
    </div>
  );
};
