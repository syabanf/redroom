import { Circle, Eraser, Expand, MousePointer2, Move3d, PaintBucket, PencilLine, RectangleHorizontal, RotateCw, Ruler, SquareStack, type LucideIcon } from 'lucide-react'
import type { ModelTool } from '../../three/Modeler'

interface ToolInfo {
  id: ModelTool
  label: string
  key: string
  icon: LucideIcon
  hint: string
  /** What the size box takes. Without it the tool has no size to type. */
  size?: string
}
export const MODEL_TOOLS: readonly ToolInfo[] = [
  { id: 'select', label: 'Select', key: 'V', icon: MousePointer2, hint: 'Click a part. Shift adds shapes to the selection.' },
  { id: 'line', label: 'Line', key: 'L', icon: PencilLine, hint: 'Click corner after corner. Click the first one, or press Enter, to close the face.', size: 'Length' },
  { id: 'rectangle', label: 'Rectangle', key: 'R', icon: RectangleHorizontal, hint: 'Click two corners, on the floor, a shape or a wall.', size: 'Width × depth' },
  { id: 'circle', label: 'Circle', key: 'C', icon: Circle, hint: 'Click the center, then the edge.', size: 'Radius' },
  { id: 'push', label: 'Push/Pull', key: 'P', icon: SquareStack, hint: 'Click a face, move, and click again. Works on shapes, walls and the wall top.', size: 'Distance' },
  { id: 'offset', label: 'Offset', key: 'F', icon: Expand, hint: 'Click the top of a shape, then set the distance from its edge.', size: 'Distance' },
  { id: 'move', label: 'Move', key: 'M', icon: Move3d, hint: 'Click a part, then the place it goes to. Arrow keys lock an axis.', size: 'Distance' },
  { id: 'rotate', label: 'Rotate', key: 'Q', icon: RotateCw, hint: 'Click a part, then turn it in steps of 15°.', size: 'Angle' },
  { id: 'measure', label: 'Tape measure', key: 'T', icon: Ruler, hint: 'Click two points. The dimension stays in the model.', size: 'Length' },
  { id: 'paint', label: 'Paint', key: 'B', icon: PaintBucket, hint: 'Choose a material, then click a shape, wall, floor, ceiling or cabinet.' },
  { id: 'erase', label: 'Eraser', key: 'E', icon: Eraser, hint: 'Click a shape, furniture or a dimension to remove it.' },
]
