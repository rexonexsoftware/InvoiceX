import React from 'react';
import { Lock, Unlock, ArrowUp, ArrowDown, Copy, Trash2 } from 'lucide-react';

export default function CanvasElementWrapper({
  element,
  isSelected,
  onSelect,
  onDragStart,
  onResizeStart,
  onRotateStart,
  onDuplicate,
  onDelete,
  onToggleLock,
  onOrderChange,
  zoom,
  children
}) {
  const isLocked = element.locked;

  const handlePointerDown = (e) => {
    // Prevent selections/dragging from triggering multiple event handlers
    e.stopPropagation();
    
    // Select the element
    onSelect(element.id);
    
    if (isLocked) return;
    
    // If clicking on a handle, do not trigger standard drag move
    if (e.target.closest('.resize-handle') || e.target.closest('.rotate-handle') || e.target.closest('.element-toolbar')) {
      return;
    }
    
    // Trigger move drag
    onDragStart(e, element.id);
  };

  const handleResizePointerDown = (e, handle) => {
    e.stopPropagation();
    e.preventDefault();
    onResizeStart(e, element.id, handle);
  };

  const handleRotatePointerDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    onRotateStart(e, element.id);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      className={`absolute select-none group ${
        isSelected ? 'ring-2 ring-blue-500 ring-offset-0 z-50' : 'hover:ring-1 hover:ring-blue-300'
      }`}
      style={{
        left: `${element.x}px`,
        top: `${element.y}px`,
        width: `${element.width}px`,
        height: `${element.height}px`,
        transform: `rotate(${element.rotation || 0}deg)`,
        transformOrigin: 'center center',
        zIndex: element.zIndex || 10,
        cursor: isLocked ? 'not-allowed' : 'move'
      }}
    >
      {/* Actual Element Content rendered inside */}
      <div className="w-full h-full overflow-hidden relative">
        {children}
      </div>

      {/* Lock floating indicator if locked */}
      {isLocked && (
        <div className="absolute -top-3.5 -right-3.5 bg-slate-900 text-white p-1 rounded-full shadow-lg border border-slate-700 z-50 scale-75 md:scale-100">
          <Lock className="w-3.5 h-3.5" />
        </div>
      )}

      {/* Interactive Selection Overlays (Active when selected and not locked) */}
      {isSelected && !isLocked && (
        <>
          {/* Corner Resize Handles */}
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'nw')}
            className="resize-handle absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-full left-0 top-0 -translate-x-1/2 -translate-y-1/2 shadow cursor-nwse-resize z-50"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'ne')}
            className="resize-handle absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-full right-0 top-0 translate-x-1/2 -translate-y-1/2 shadow cursor-nesw-resize z-50"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'sw')}
            className="resize-handle absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-full left-0 bottom-0 -translate-x-1/2 translate-y-1/2 shadow cursor-nesw-resize z-50"
          />
          <div
            onPointerDown={(e) => handleResizePointerDown(e, 'se')}
            className="resize-handle absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-full right-0 bottom-0 translate-x-1/2 translate-y-1/2 shadow cursor-nwse-resize z-50"
          />

          {/* Rotation Handle Lever */}
          <div className="absolute left-1/2 -translate-x-1/2 bottom-[-24px] flex flex-col items-center z-50">
            <div className="w-[1.5px] h-3.5 bg-blue-500" />
            <div
              onPointerDown={handleRotatePointerDown}
              className="rotate-handle w-5 h-5 rounded-full border-2 border-blue-500 bg-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing hover:bg-slate-50"
              title="Rotate Element"
            >
              <svg className="w-3 h-3 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3 3 3" />
              </svg>
            </div>
          </div>

          {/* Quick Floating Action Toolbar */}
          <div 
            className="element-toolbar absolute -top-12 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-sm text-white px-2.5 py-1.5 rounded-full shadow-2xl border border-slate-700 flex items-center gap-2.5 z-[100] scale-90 md:scale-100"
            style={{ transform: `translateX(-50%) scale(${1 / zoom})`, transformOrigin: 'bottom center' }}
          >
            <button
              onClick={() => onToggleLock(element.id)}
              className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="Lock Element"
            >
              <Unlock className="w-3.5 h-3.5" />
            </button>
            <span className="w-[1px] h-3 bg-white/20" />
            <button
              onClick={() => onOrderChange(element.id, 'up')}
              className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="Bring Forward"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onOrderChange(element.id, 'down')}
              className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="Send Backward"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <span className="w-[1px] h-3 bg-white/20" />
            <button
              onClick={() => onDuplicate(element.id)}
              className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="Duplicate Element"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(element.id)}
              className="p-1.5 rounded hover:bg-rose-500/20 text-rose-450 hover:text-rose-300 transition-colors"
              title="Delete Element"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}

      {/* Lock toolbar (if locked, allow unlocking) */}
      {isSelected && isLocked && (
        <div 
          className="element-toolbar absolute -top-12 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-2.5 py-1.5 rounded-full shadow-2xl border border-slate-700 flex items-center gap-1.5 z-[100]"
          style={{ transform: `translateX(-50%) scale(${1 / zoom})`, transformOrigin: 'bottom center' }}
        >
          <button
            onClick={() => onToggleLock(element.id)}
            className="p-1.5 rounded hover:bg-white/10 text-white flex items-center gap-1.5 text-[10px] font-bold uppercase transition-colors"
            title="Unlock Element"
          >
            <Lock className="w-3.5 h-3.5 text-rose-400" />
            Unlock
          </button>
        </div>
      )}
    </div>
  );
}
