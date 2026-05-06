import React from 'react';
import { Loader2 } from 'lucide-react';
import { motion } from 'motion/react';

interface LoaderProps {
  size?: number;
  className?: string;
}

export const Loader: React.FC<LoaderProps> = ({ size = 24, className = "text-blue-600" }) => {
  return (
    <motion.div
      animate={{ rotate: 360 }}
      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
      className={`inline-block ${className}`}
    >
      <Loader2 size={size} />
    </motion.div>
  );
};
