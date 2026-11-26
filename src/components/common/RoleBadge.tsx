import React from 'react';
import { ShieldCheck, UserCheck } from 'lucide-react';
import type { UserRole } from '../../firebase/types';

interface RoleBadgeProps {
  role?: UserRole;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}

export function RoleBadge({ role = 'member', size = 'sm', showIcon = true }: RoleBadgeProps) {
  const isAdmin = role === 'admin';

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3 py-1.5 gap-1.5',
  }[size];

  if (isAdmin) {
    return (
      <span
        className={`inline-flex items-center font-bold tracking-tight rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-amber-500 text-white shadow-xs ${sizeClasses}`}
        title="Administrateur Vérifié"
      >
        {showIcon && <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />}
        <span>Admin</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full bg-slate-100 text-slate-700 border border-slate-200/80 ${sizeClasses}`}
      title="Membre AgoraLink"
    >
      {showIcon && <UserCheck className="w-3 h-3 text-slate-400" />}
      <span>Membre</span>
    </span>
  );
}
