import { useEffect, useMemo, useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useDroppable, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useForm } from 'react-hook-form';
import {
  Alert, Box, Button, Card, CardContent, Chip, IconButton, Paper, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import DragIndicator from '@mui/icons-material/DragIndicator';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import { errorMessage } from '../../../api/client';
import { useSaveLayout } from '../../../api/builder';
import type { FieldDef, ModuleDef } from '../../../api/types';
import { useNotify } from '../../../components/Notifier';
import { FieldInput } from '../../../crm/FieldInput';
import { initialValues, type FormValue } from '../../../crm/fields';
import { TYPE_LABEL, layoutPayload, layoutProblems, moveField, newSectionId, toLayout, type LayoutSection } from './builder';

const SECTION_PREFIX = 'section:';

interface FieldItemProps {
  field: FieldDef;
  onMove: (dir: -1 | 1) => void;
  canUp: boolean;
  canDown: boolean;
  disabled?: boolean;
  /** Custom layouts: take the field out of the layout (required fields stay). */
  onRemove?: () => void;
  /** Wizards: what removing does, and whether required fields can be removed too. */
  removeText?: string;
  removeRequired?: boolean;
}

/** One draggable field chip inside a section. */
function FieldItem({ field, onMove, canUp, canDown, disabled, onRemove, removeText = 'Remove from layout', removeRequired }: FieldItemProps) {
  const keep = !removeRequired && field.required && !field.readOnly;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: field.name, disabled });
  return (
    <Paper
      ref={setNodeRef}
      variant="outlined"
      sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5, opacity: isDragging ? 0.4 : 1, transform: CSS.Transform.toString(transform), transition, bgcolor: 'background.paper' }}
    >
      <IconButton ref={setActivatorNodeRef} size="small" aria-label={`Drag ${field.label}`} disabled={disabled} {...attributes} {...listeners} sx={{ cursor: disabled ? undefined : 'grab', touchAction: 'none' }}>
        <DragIndicator fontSize="small" />
      </IconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>{field.label}{field.required && <Box component="span" sx={{ color: 'error.main' }}> *</Box>}</Typography>
        <Typography variant="caption" color="text.secondary">{TYPE_LABEL[field.type]}</Typography>
      </Box>
      {!disabled && (
        <>
          <IconButton size="small" aria-label={`Move ${field.label} up`} disabled={!canUp} onClick={() => onMove(-1)}><ArrowUpward fontSize="inherit" /></IconButton>
          <IconButton size="small" aria-label={`Move ${field.label} down`} disabled={!canDown} onClick={() => onMove(1)}><ArrowDownward fontSize="inherit" /></IconButton>
          {onRemove && (
            <Tooltip title={keep ? 'Required fields stay in every layout' : removeText}>
              <span>
                <IconButton size="small" aria-label={`${removeText.replace(/ .*/, '')} ${field.label} ${removeText.replace(/^\S+ /, '')}`} disabled={keep} onClick={onRemove}><Close fontSize="inherit" /></IconButton>
              </span>
            </Tooltip>
          )}
        </>
      )}
    </Paper>
  );
}

/** Drop target for a section (so empty sections can receive fields). */
function SectionDrop({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: SECTION_PREFIX + id });
  return (
    <Stack ref={setNodeRef} spacing={1} sx={{ minHeight: 56, p: 1, borderRadius: 1, border: 1, borderStyle: 'dashed', borderColor: isOver ? 'primary.main' : 'divider', bgcolor: isOver ? 'action.hover' : undefined }}>
      {children}
    </Stack>
  );
}

/** Read-only rendering of the form as users will see it. */
export function Preview({ module, sections }: { module: ModuleDef; sections: LayoutSection[] }) {
  const { control } = useForm<Record<string, FormValue>>({ defaultValues: initialValues(module) });
  const byName = new Map(module.fields.map((f) => [f.name, f]));
  return (
    <Stack spacing={3} component="form" aria-label="Form preview" onSubmit={(e) => e.preventDefault()}>
      {sections.filter((s) => s.fields.length).map((s) => (
        <Box key={s.id} component="fieldset" disabled sx={{ border: 0, p: 0, m: 0 }}>
          <Typography component="legend" variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5 }}>{s.name || 'Untitled section'}</Typography>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            {s.fields.map((n) => byName.get(n)).filter((f) => !!f).filter((f) => !f.readOnly).map((f) => (
              <Box key={f.name} sx={{ gridColumn: f.type === 'textarea' ? '1 / -1' : undefined }}>
                <FieldInput field={f} control={control} />
              </Box>
            ))}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

interface SectionsDesignerProps {
  module: ModuleDef;
  sections: LayoutSection[];
  onChange: (sections: LayoutSection[]) => void;
  readOnly?: boolean;
  /** Custom layouts: fields can be taken out of the layout. */
  removable?: boolean;
  /** Wizards: the remove button's words ("Remove from screen"), and required fields removable too. */
  removeText?: string;
  removeRequired?: boolean;
}

/** Drag-and-drop editor for sections and the order of their fields (keyboard accessible). */
export function SectionsDesigner({ module, sections, onChange: update, readOnly, removable, removeText, removeRequired }: SectionsDesignerProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const byName = useMemo(() => new Map(module.fields.map((f) => [f.name, f])), [module.fields]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const sectionOf = (id: string) => (id.startsWith(SECTION_PREFIX) ? sections.find((s) => s.id === id.slice(SECTION_PREFIX.length)) : sections.find((s) => s.fields.includes(id)));

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  // Moving across sections happens while dragging, so the target list makes room.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = sectionOf(String(active.id));
    const to = sectionOf(String(over.id));
    if (!from || !to || from.id === to.id) return;
    const index = String(over.id).startsWith(SECTION_PREFIX) ? to.fields.length : to.fields.indexOf(String(over.id));
    update(moveField(sections, String(active.id), to.id, index));
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const section = sectionOf(String(active.id));
    if (!section || String(over.id).startsWith(SECTION_PREFIX)) return;
    const from = section.fields.indexOf(String(active.id));
    const to = section.fields.indexOf(String(over.id));
    if (from !== to && to >= 0) update(sections.map((s) => (s.id === section.id ? { ...s, fields: arrayMove(s.fields, from, to) } : s)));
  };

  const moveWithin = (sectionId: string, index: number, dir: -1 | 1) =>
    update(sections.map((s) => (s.id === sectionId ? { ...s, fields: arrayMove(s.fields, index, index + dir) } : s)));
  const removeField = (name: string) => update(sections.map((s) => ({ ...s, fields: s.fields.filter((f) => f !== name) })));
  const moveSection = (index: number, dir: -1 | 1) => update(arrayMove(sections, index, index + dir));
  const renameSection = (id: string, name: string) => update(sections.map((s) => (s.id === id ? { ...s, name } : s)));
  const removeSection = (id: string) => update(sections.filter((s) => s.id !== id));
  const addSection = () => update([...sections, { id: newSectionId(), name: `Section ${sections.length + 1}`, fields: [] }]);
  const activeField = activeId ? byName.get(activeId) : undefined;

  return (
    <>
      {!readOnly && (
        <Typography variant="body2" color="text.secondary">
          Drag fields by their handle, or focus a handle and use Space and the arrow keys. Empty sections are removed when you save.
        </Typography>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
          {sections.map((s, si) => (
            <Card key={s.id} variant="outlined">
              <CardContent>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
                  <TextField size="small" label="Section name" value={s.name} onChange={(e) => renameSection(s.id, e.target.value)} disabled={readOnly} fullWidth
                    error={!s.name.trim()} slotProps={{ htmlInput: { maxLength: 60 } }} />
                  {!readOnly && (
                    <>
                      <Tooltip title="Move section up"><span><IconButton size="small" aria-label={`Move section ${s.name} up`} disabled={si === 0} onClick={() => moveSection(si, -1)}><ArrowUpward fontSize="small" /></IconButton></span></Tooltip>
                      <Tooltip title="Move section down"><span><IconButton size="small" aria-label={`Move section ${s.name} down`} disabled={si === sections.length - 1} onClick={() => moveSection(si, 1)}><ArrowDownward fontSize="small" /></IconButton></span></Tooltip>
                      <Tooltip title={s.fields.length ? 'Move its fields out first' : 'Remove section'}>
                        <span><IconButton size="small" aria-label={`Remove section ${s.name}`} disabled={s.fields.length > 0} onClick={() => removeSection(s.id)}><DeleteOutline fontSize="small" /></IconButton></span>
                      </Tooltip>
                    </>
                  )}
                </Stack>
                <SortableContext items={s.fields} strategy={verticalListSortingStrategy}>
                  <SectionDrop id={s.id}>
                    {s.fields.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 1 }}>Drop fields here</Typography>}
                    {s.fields.map((name, fi) => {
                      const f = byName.get(name);
                      return f ? (
                        <FieldItem key={name} field={f} disabled={readOnly} canUp={fi > 0} canDown={fi < s.fields.length - 1} onMove={(dir) => moveWithin(s.id, fi, dir)}
                          onRemove={removable ? () => removeField(name) : undefined} removeText={removeText} removeRequired={removeRequired} />
                      ) : null;
                    })}
                  </SectionDrop>
                </SortableContext>
              </CardContent>
            </Card>
          ))}
        </Box>
        <DragOverlay>
          {activeField && (
            <Paper elevation={6} sx={{ px: 2, py: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>{activeField.label}</Typography>
            </Paper>
          )}
        </DragOverlay>
      </DndContext>
      {!readOnly && <Box><Button startIcon={<Add />} onClick={addSection}>Add section</Button></Box>}
    </>
  );
}

/** The standard layout: every field of the module, stored on the fields themselves. */
export function LayoutDesigner({ module, readOnly }: { module: ModuleDef; readOnly?: boolean }) {
  const save = useSaveLayout(module.name);
  const notify = useNotify();
  const [sections, setSections] = useState<LayoutSection[]>(() => toLayout(module));
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<'design' | 'preview'>('design');

  // Reload when the module changes elsewhere (e.g. a field was added), unless there are unsaved edits.
  useEffect(() => {
    if (!dirty) setSections(toLayout(module));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module.version]);

  const update = (next: LayoutSection[]) => {
    setSections(next);
    setDirty(true);
  };

  const problems = layoutProblems(sections);
  const onSave = async () => {
    try {
      await save.mutateAsync(layoutPayload(sections));
      setDirty(false);
      notify('Layout saved');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <ToggleButtonGroup exclusive size="small" value={view} onChange={(_, v) => v && setView(v)} aria-label="Layout view">
          <ToggleButton value="design">Design</ToggleButton>
          <ToggleButton value="preview">Preview</ToggleButton>
        </ToggleButtonGroup>
        {!readOnly && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {dirty && <Chip size="small" color="warning" variant="outlined" label="Unsaved changes" />}
            <Button disabled={!dirty} onClick={() => { setSections(toLayout(module)); setDirty(false); }}>Discard</Button>
            <Button variant="contained" disabled={!dirty || problems.length > 0} loading={save.isPending} onClick={onSave}>Save layout</Button>
          </Stack>
        )}
      </Stack>
      {problems.length > 0 && <Alert severity="warning">{problems.join('. ')}</Alert>}

      {view === 'preview' ? (
        <Card variant="outlined"><CardContent><Preview module={module} sections={sections} /></CardContent></Card>
      ) : (
        <SectionsDesigner module={module} sections={sections} onChange={update} readOnly={readOnly} />
      )}
    </Stack>
  );
}
