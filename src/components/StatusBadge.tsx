import React from 'react';

const STYLE_MAP: Record<string, string> = {
  // Green - confirmed / booked
  已订: 'bg-[#266041]/10 text-[#266041] border-[#266041]/25',
  已确认: 'bg-[#266041]/10 text-[#266041] border-[#266041]/25',
  含早: 'bg-[#266041]/10 text-[#266041] border-[#266041]/25',
  booked: 'bg-[#266041]/10 text-[#266041] border-[#266041]/25',

  // Indigo - planned / preferred
  已定首选: 'bg-[#264673]/10 text-[#264673] border-[#264673]/25',
  planned: 'bg-[#264673]/10 text-[#264673] border-[#264673]/25',

  // Amber - pending / backup / watch
  待确认: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',
  待取号: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',
  待酒店代订: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',
  待取票: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',
  待补信息: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',
  备选: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',

  // Red - unbooked / urgent
  未定: 'bg-[#B23226]/10 text-[#B23226] border-[#B23226]/25',
  未订: 'bg-[#B23226]/10 text-[#B23226] border-[#B23226]/25',
  待决抢位: 'bg-[#B23226]/10 text-[#B23226] border-[#B23226]/25',
  tbd: 'bg-[#B23226]/10 text-[#B23226] border-[#B23226]/25',
  urgent: 'bg-[#B23226]/10 text-[#B23226] border-[#B23226]/25',
  high: 'bg-[#A65E09]/10 text-[#A65E09] border-[#A65E09]/25',

  // Neutral - done / skipped
  done: 'bg-[#EFECE4] text-[#5E5A51] border-[#DDD7CA]',
  skipped: 'bg-[#EFECE4] text-[#7D786E] border-[#DDD7CA] line-through',
  不吃: 'bg-[#EFECE4] text-[#5E5A51] border-[#DDD7CA]',
  normal: 'bg-[#EFECE4] text-[#5E5A51] border-[#DDD7CA]',
};

const LABEL_MAP: Record<string, string> = {
  booked: '已订',
  planned: '已排',
  tbd: '待定',
  done: '已去',
  skipped: '跳过',
  urgent: '紧急',
  high: '重要',
  normal: '待定',
};

export const StatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const cls = STYLE_MAP[status] || 'bg-[#EFECE4] text-[#5E5A51] border-[#DDD7CA]';
  const text = label || LABEL_MAP[status] || status;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none ${cls}`}
    >
      {text}
    </span>
  );
};
