import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'solid' | 'disable' | 'icon';
  size?: 'large' | 'small';
  selected?: boolean;
  title: string;
  icon?: React.ReactNode;
  textClassName?: string;
}

export default function Button({
  variant = 'solid',
  size = 'large',
  selected = false,
  title,
  icon,
  className = "",
  textClassName = "",
  disabled = false,
  type = "button",
  ...props
}: ButtonProps) {
  const isDisable = variant === 'disable' || disabled;

  // Base background & text colors from theme:
  // - primary: '#4E51E8'
  // - primaryBg: '#F2F2FF'
  // - inactive: '#C3C9D1'
  // - inactiveBg: '#F0F1F3'
  // - white: '#FFFFFF'
  // - black: '#000000'
  let buttonBg = "bg-[#F0F1F3]";
  let textColor = "text-[#C3C9D1]";

  if (isDisable) {
    buttonBg = "bg-[#C3C9D1]";
    textColor = "text-white cursor-not-allowed";
  } else if (variant === 'icon') {
    buttonBg = "bg-black active:scale-[0.98] transition-transform";
    textColor = "text-white";
  } else if (variant === 'solid') {
    if (selected) {
      buttonBg = "bg-[#F2F2FF] active:scale-[0.98] transition-transform";
      textColor = "text-[#4E51E8]";
    } else {
      buttonBg = "bg-[#F0F1F3]";
      textColor = "text-[#C3C9D1]";
    }
  }

  const heightClass = size === 'large' ? 'h-14' : (variant === 'solid' ? 'h-[42px]' : 'h-11');
  const widthClass = size === 'large' ? 'w-full min-w-[160px]' : 'min-w-[132px]';
  const fontClass = isDisable ? 'font-bold' : 'font-semibold';

  return (
    <button
      type={type}
      disabled={isDisable}
      className={`rounded-lg flex items-center justify-center px-4 transition-all ${heightClass} ${widthClass} ${buttonBg} ${fontClass} ${className}`}
      {...props}
    >
      <div className="flex items-center justify-center gap-1.5 z-10">
        {icon && <span className="flex items-center shrink-0">{icon}</span>}
        <span className={`text-[16px] tracking-[-0.3px] ${textColor} ${textClassName}`}>
          {title}
        </span>
      </div>
    </button>
  );
}
