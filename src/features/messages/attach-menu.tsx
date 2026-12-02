"use client";

import { FolderSearch, Paperclip, Upload } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/menu";
import { IconButton } from "@/ui/icon-button";

/** The composer's paperclip: upload from this device, or pick a file that already lives in AheadOne. */
export function AttachMenu({ disabled, onUpload, onChoose }: { disabled?: boolean; onUpload: () => void; onChoose: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="Attach files" size="sm" disabled={disabled} data-testid="attach-menu">
          <Paperclip aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top">
        <DropdownMenuItem onSelect={onUpload}>
          <Upload aria-hidden /> Upload from device
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onChoose}>
          <FolderSearch aria-hidden /> Choose from files
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
