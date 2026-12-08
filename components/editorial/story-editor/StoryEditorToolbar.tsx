'use client';

import {
  useEffect,
  useRef,
  useState,
} from 'react';

import type {
  Editor,
} from '@tiptap/react';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  ChevronDown,
  Code2,
  Eraser,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Palette,
  Pilcrow,
  Quote,
  Redo,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Underline as UnderlineIcon,
  Undo,
} from 'lucide-react';

import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import {
  cn,
} from '@/lib/utils';

/* ========================================================= */
/* TYPES */
/* ========================================================= */

interface StoryEditorToolbarProps {
  editor: Editor;

  dict: Dictionary;
  locale?:'en'|'es';

  onSetLink: () => void;

  onOpenImagePicker: () => void;
  allowMedia?:boolean;
}

type ToolbarMode =
  | 'wide'
  | 'medium'
  | 'compact';

/* ========================================================= */
/* COMPONENT */
/* ========================================================= */

export function StoryEditorToolbar({
  editor,
  dict,
  locale='en',
  onSetLink,
  onOpenImagePicker,allowMedia=true,
}: StoryEditorToolbarProps) {
  const t=(en:string,es:string)=>locale==='es'?es:en;
  const toolbarRef =
    useRef<HTMLDivElement>(
      null
    );

  const [
    toolbarWidth,
    setToolbarWidth,
  ] = useState(0);

  useEffect(() => {
    const element =
      toolbarRef.current;

    if (!element) {
      return;
    }

    const observer =
      new ResizeObserver(
        (entries) => {
          const entry =
            entries[0];

          if (!entry) {
            return;
          }

          setToolbarWidth(
            entry.contentRect.width
          );
        }
      );

    observer.observe(
      element
    );

    return () => {
      observer.disconnect();
    };
  }, []);

  const mode:
    ToolbarMode =
    toolbarWidth >= 1080
      ? 'wide'
      : toolbarWidth >= 760
        ? 'medium'
        : 'compact';

  const currentColor =
    editor.getAttributes(
      'textStyle'
    ).color as
    | string
    | undefined;

  function toggleHighlight() {
    editor
      .chain()
      .focus()
      .toggleHighlight({
        color: '#FFD735',
      })
      .run();
  }

  function clearFormatting() {
    editor
      .chain()
      .focus()
      .unsetAllMarks()
      .clearNodes()
      .unsetTextAlign()
      .run();
  }

  return (
    <div
      ref={toolbarRef}
      role="group"
      aria-label={t('Article formatting','Formato del artículo')}
      className="
        sticky
        top-12
        z-40
        w-full
        border-b
        border-border
        bg-white
        px-3
        py-2
      "
    >
      <div
        className="
          flex
          min-w-0
          flex-wrap
          items-center
          gap-0.5
        "
      >
        {/* Core text */}

        <ToolbarButton
          onClick={() =>
            editor
              .chain()
              .focus()
              .toggleBold()
              .run()
          }
          active={
            editor.isActive(
              'bold'
            )
          }
          label={t('Bold','Negrita')}
          icon={Bold}
        />

        <ToolbarButton
          onClick={() =>
            editor
              .chain()
              .focus()
              .toggleItalic()
              .run()
          }
          active={
            editor.isActive(
              'italic'
            )
          }
          label={t('Italic','Cursiva')}
          icon={Italic}
        />

        {mode === 'wide' && (
          <>
            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleUnderline()
                  .run()
              }
              active={
                editor.isActive(
                  'underline'
                )
              }
              label={t('Underline','Subrayado')}
              icon={
                UnderlineIcon
              }
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleStrike()
                  .run()
              }
              active={
                editor.isActive(
                  'strike'
                )
              }
              label={t('Strikethrough','Tachado')}
              icon={
                Strikethrough
              }
            />
          </>
        )}

        {/* Text menu */}

        <ToolbarMenu
          label={t('Text','Texto')}
          icon={
            UnderlineIcon
          }
        >
          {mode !== 'wide' && (
            <>
              <MenuAction
                label={t('Underline','Subrayado')}
                icon={
                  UnderlineIcon
                }
                active={
                  editor.isActive(
                    'underline'
                  )
                }
                onSelect={() =>
                  editor
                    .chain()
                    .focus()
                    .toggleUnderline()
                    .run()
                }
              />

              <MenuAction
                label={t('Strikethrough','Tachado')}
                icon={
                  Strikethrough
                }
                active={
                  editor.isActive(
                    'strike'
                  )
                }
                onSelect={() =>
                  editor
                    .chain()
                    .focus()
                    .toggleStrike()
                    .run()
                }
              />

              <MenuSeparator />
            </>
          )}

          <MenuAction
            label={t('Superscript','Superíndice')}
            icon={
              SuperscriptIcon
            }
            active={
              editor.isActive(
                'superscript'
              )
            }
            onSelect={() =>
              editor
                .chain()
                .focus()
                .toggleSuperscript()
                .run()
            }
          />

          <MenuAction
            label={t('Subscript','Subíndice')}
            icon={
              SubscriptIcon
            }
            active={
              editor.isActive(
                'subscript'
              )
            }
            onSelect={() =>
              editor
                .chain()
                .focus()
                .toggleSubscript()
                .run()
            }
          />

          <MenuAction
            label={t('Inline code','Código en línea')}
            icon={Code2}
            active={
              editor.isActive(
                'code'
              )
            }
            onSelect={() =>
              editor
                .chain()
                .focus()
                .toggleCode()
                .run()
            }
          />

          <MenuSeparator />

          <MenuAction
            label={t('Highlight','Resaltar')}
            icon={
              Highlighter
            }
            active={
              editor.isActive(
                'highlight'
              )
            }
            onSelect={
              toggleHighlight
            }
          />

          <DropdownMenu.Label
            className="
              px-2
              pb-1
              pt-2
              text-[10px]
              font-bold
              uppercase
              tracking-[0.08em]
              text-muted-foreground
            "
          >
            {t('Text color','Color del texto')}
          </DropdownMenu.Label>

          <div className="px-2 pb-2">
            <label className="relative flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-foreground hover:bg-surface-muted focus-within:ring-2 focus-within:ring-primary">
              <Palette className="h-4 w-4" aria-hidden/> {t('Choose color','Elegir color')}
              <span className="ml-auto h-4 w-4 rounded-full border border-border" style={{backgroundColor:currentColor??'#000000'}}/>
              <input aria-label={t('Choose color','Elegir color')} type="color" value={currentColor??'#000000'} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onChange={e=>editor.chain().focus().setColor(e.target.value).run()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"/>
            </label>
          </div>

          <MenuAction
            label={t('Remove text color','Quitar color del texto')}
            icon={Eraser}
            onSelect={() =>
              editor
                .chain()
                .focus()
                .unsetColor()
                .run()
            }
          />
        </ToolbarMenu>

        <Divider />

        {/* Styles */}

        {mode === 'wide' ? (
          <>
            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setParagraph()
                  .run()
              }
              active={
                editor.isActive(
                  'paragraph'
                )
              }
              label={t('Paragraph','Párrafo')}
              icon={Pilcrow}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleHeading({
                    level: 2,
                  })
                  .run()
              }
              active={
                editor.isActive(
                  'heading',
                  {
                    level: 2,
                  }
                )
              }
              label={t('Heading 2','Título de sección')}
              icon={Heading2}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleHeading({
                    level: 3,
                  })
                  .run()
              }
              active={
                editor.isActive(
                  'heading',
                  {
                    level: 3,
                  }
                )
              }
              label={t('Heading 3','Título de subsección')}
              icon={Heading3}
            />
          </>
        ) : (
          <ToolbarMenu
            label={t('Styles','Estilos')}
            icon={Pilcrow}
          >
            <MenuAction
              label={t('Paragraph','Párrafo')}
              icon={Pilcrow}
              active={
                editor.isActive(
                  'paragraph'
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setParagraph()
                  .run()
              }
            />

            <MenuAction
              label={t('Heading 2','Título de sección')}
              icon={Heading2}
              active={
                editor.isActive(
                  'heading',
                  {
                    level: 2,
                  }
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleHeading({
                    level: 2,
                  })
                  .run()
              }
            />

            <MenuAction
              label={t('Heading 3','Título de subsección')}
              icon={Heading3}
              active={
                editor.isActive(
                  'heading',
                  {
                    level: 3,
                  }
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleHeading({
                    level: 3,
                  })
                  .run()
              }
            />
          </ToolbarMenu>
        )}

        <Divider />

        {/* Alignment */}

        {mode === 'wide' ? (
          <>
            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'left'
                  )
                  .run()
              }
              active={
                editor.isActive({
                  textAlign:
                    'left',
                })
              }
              label={t('Align left','Alinear a la izquierda')}
              icon={AlignLeft}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'center'
                  )
                  .run()
              }
              active={
                editor.isActive({
                  textAlign:
                    'center',
                })
              }
              label={t('Align center','Centrar')}
              icon={
                AlignCenter
              }
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'right'
                  )
                  .run()
              }
              active={
                editor.isActive({
                  textAlign:
                    'right',
                })
              }
              label={t('Align right','Alinear a la derecha')}
              icon={AlignRight}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'justify'
                  )
                  .run()
              }
              active={
                editor.isActive({
                  textAlign:
                    'justify',
                })
              }
              label={t('Justify','Justificar')}
              icon={
                AlignJustify
              }
            />
          </>
        ) : (
          <ToolbarMenu
            label={t('Alignment','Alineación')}
            icon={AlignLeft}
          >
            <MenuAction
              label={t('Align left','Alinear a la izquierda')}
              icon={AlignLeft}
              active={
                editor.isActive({
                  textAlign:
                    'left',
                })
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'left'
                  )
                  .run()
              }
            />

            <MenuAction
              label={t('Align center','Centrar')}
              icon={
                AlignCenter
              }
              active={
                editor.isActive({
                  textAlign:
                    'center',
                })
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'center'
                  )
                  .run()
              }
            />

            <MenuAction
              label={t('Align right','Alinear a la derecha')}
              icon={AlignRight}
              active={
                editor.isActive({
                  textAlign:
                    'right',
                })
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'right'
                  )
                  .run()
              }
            />

            <MenuAction
              label={t('Justify','Justificar')}
              icon={
                AlignJustify
              }
              active={
                editor.isActive({
                  textAlign:
                    'justify',
                })
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setTextAlign(
                    'justify'
                  )
                  .run()
              }
            />
          </ToolbarMenu>
        )}

        <Divider />

        {/* Blocks */}

        {mode === 'wide' ? (
          <>
            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleBulletList()
                  .run()
              }
              active={
                editor.isActive(
                  'bulletList'
                )
              }
              label={t('Bullet list','Lista con viñetas')}
              icon={List}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleOrderedList()
                  .run()
              }
              active={
                editor.isActive(
                  'orderedList'
                )
              }
              label={t('Numbered list','Lista numerada')}
              icon={
                ListOrdered
              }
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleBlockquote()
                  .run()
              }
              active={
                editor.isActive(
                  'blockquote'
                )
              }
              label={t('Block quote','Cita')}
              icon={Quote}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .toggleCodeBlock()
                  .run()
              }
              active={
                editor.isActive(
                  'codeBlock'
                )
              }
              label={t('Code block','Bloque de código')}
              icon={Code2}
            />

            <ToolbarButton
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .setHorizontalRule()
                  .run()
              }
              active={false}
              label={t('Divider','Separador')}
              icon={Minus}
            />
          </>
        ) : (
          <ToolbarMenu
            label={t('Blocks','Bloques')}
            icon={List}
          >
            <MenuAction
              label={t('Bullet list','Lista con viñetas')}
              icon={List}
              active={
                editor.isActive(
                  'bulletList'
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleBulletList()
                  .run()
              }
            />

            <MenuAction
              label={t('Numbered list','Lista numerada')}
              icon={
                ListOrdered
              }
              active={
                editor.isActive(
                  'orderedList'
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleOrderedList()
                  .run()
              }
            />

            <MenuAction
              label={t('Block quote','Cita')}
              icon={Quote}
              active={
                editor.isActive(
                  'blockquote'
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleBlockquote()
                  .run()
              }
            />

            <MenuAction
              label={t('Code block','Bloque de código')}
              icon={Code2}
              active={
                editor.isActive(
                  'codeBlock'
                )
              }
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .toggleCodeBlock()
                  .run()
              }
            />

            <MenuAction
              label={t('Divider','Separador')}
              icon={Minus}
              onSelect={() =>
                editor
                  .chain()
                  .focus()
                  .setHorizontalRule()
                  .run()
              }
            />
          </ToolbarMenu>
        )}

        <Divider />

        {/* Insert */}

        {mode ===
          'compact' ? (
          <ToolbarMenu
            label={t('Insert','Insertar')}
            icon={LinkIcon}
          >
            <MenuAction
              label={t('Link','Enlace')}
              icon={LinkIcon}
              active={
                editor.isActive(
                  'link'
                )
              }
              onSelect={
                onSetLink
              }
            />

            {allowMedia&&<MenuAction
              label={
                dict.story
                  .selectFromMedia
              }
              icon={
                ImageIcon
              }
              onSelect={
                onOpenImagePicker
              }
            />}
          </ToolbarMenu>
        ) : (
          <>
            <ToolbarButton
              onClick={
                onSetLink
              }
              active={
                editor.isActive(
                  'link'
                )
              }
              label={t('Link','Enlace')}
              icon={LinkIcon}
            />

            {allowMedia&&<ToolbarButton
              onClick={
                onOpenImagePicker
              }
              active={false}
              label={
                dict.story
                  .selectFromMedia
              }
              icon={
                ImageIcon
              }
            />}
          </>
        )}

        <div
          className="
            min-w-1
            flex-1
          "
        />

        {/* More */}

        <ToolbarMenu
          label={t('More','Más')}
          icon={Eraser}
        >
          <MenuAction
            label={t('Clear formatting','Borrar formato')}
            icon={Eraser}
            onSelect={
              clearFormatting
            }
          />
        </ToolbarMenu>

        <Divider />

        {/* History */}

        <ToolbarButton
          onClick={() =>
            editor
              .chain()
              .focus()
              .undo()
              .run()
          }
          active={false}
          label={t('Undo','Deshacer')}
          icon={Undo}
          disabled={
            !editor
              .can()
              .undo()
          }
        />

        <ToolbarButton
          onClick={() =>
            editor
              .chain()
              .focus()
              .redo()
              .run()
          }
          active={false}
          label={t('Redo','Rehacer')}
          icon={Redo}
          disabled={
            !editor
              .can()
              .redo()
          }
        />
      </div>
    </div>
  );
}

/* ========================================================= */
/* TOOLBAR BUTTON */
/* ========================================================= */

function ToolbarButton({
  onClick,
  active,
  label,
  icon: Icon,
  disabled,
}: {
  onClick: () => void;

  active: boolean;

  label: string;

  icon:
  React.ElementType;

  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onMouseDown={event=>event.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        `
          inline-flex
          h-8
          w-8
          shrink-0
          items-center
          justify-center
          rounded-md
          transition-colors
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-ring
          disabled:pointer-events-none
          disabled:opacity-30
        `,
        active
          ? `
            bg-deep
            text-white
          `
          : `
            text-foreground
            hover:bg-surface-subtle
          `
      )}
    >
      <Icon
        className="
          h-4
          w-4
        "
        aria-hidden
      />
    </button>
  );
}

/* ========================================================= */
/* TOOLBAR MENU */
/* ========================================================= */

function ToolbarMenu({
  label,
  icon: Icon,
  children,
}: {
  label: string;

  icon:
  React.ElementType;

  children:
  React.ReactNode;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        asChild
      >
        <button
          type="button"
          title={label}
          aria-label={label}
          className="
            inline-flex
            h-8
            shrink-0
            items-center
            gap-1
            rounded-md
            px-2
            text-sm
            text-foreground
            transition-colors
            hover:bg-surface-subtle
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
          "
        >
          <Icon
            className="
              h-4
              w-4
            "
            aria-hidden
          />

          <ChevronDown
            className="
              h-3
              w-3
              text-muted-foreground
            "
            aria-hidden
          />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="start"
          collisionPadding={8}
          className="
            z-[100]
            min-w-[190px]
            max-w-[calc(100vw-16px)]
            max-h-[var(--radix-dropdown-menu-content-available-height)]
            overflow-y-auto
            rounded-lg
            border
            border-border
            bg-white
            p-1
            shadow-xl
          "
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ========================================================= */
/* MENU ACTION */
/* ========================================================= */

function MenuAction({
  label,
  icon: Icon,
  active = false,
  onSelect,
}: {
  label: string;

  icon:
  React.ElementType;

  active?: boolean;

  onSelect:
  () => void;
}) {
  return (
    <DropdownMenu.Item
      onSelect={
        onSelect
      }
      className="
        flex
        cursor-pointer
        select-none
        items-center
        gap-2
        rounded-md
        px-2
        py-2
        text-sm
        text-foreground
        outline-none
        hover:bg-surface-muted
        focus:bg-surface-muted
      "
    >
      <Icon
        className="
          h-4
          w-4
          shrink-0
          text-muted-foreground
        "
      />

      <span
        className="
          flex-1
        "
      >
        {label}
      </span>

      {active && (
        <Check
          className="
            h-3.5
            w-3.5
            text-primary
          "
        />
      )}
    </DropdownMenu.Item>
  );
}

/* ========================================================= */
/* MENU SEPARATOR */
/* ========================================================= */

function MenuSeparator() {
  return (
    <DropdownMenu.Separator
      className="
        my-1
        h-px
        bg-border
      "
    />
  );
}

/* ========================================================= */
/* DIVIDER */
/* ========================================================= */

function Divider() {
  return (
    <span
      className="
        mx-1
        h-5
        w-px
        shrink-0
        bg-border
      "
      aria-hidden
    />
  );
}