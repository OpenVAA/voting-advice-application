import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { DrawerShape } from '#lib/components/modal/drawerHost/index.ts';

export type AnswerEditorProps = {
  /**
   * The election whose questions and best matches to show.
   */
  electionId: Id;
  /**
   * The entity type whose questions and best matches to show.
   */
  entityType: EntityType;
  /**
   * The shape of the drawer the editor is in. At the size `'content'` it has one question at a time.
   */
  shape: DrawerShape;
  /**
   * Called with the shape the user asks for by dragging the grip or pressing it.
   */
  onShape: (shape: DrawerShape) => void;
  /**
   * Called when the user drags the smallest shape down.
   */
  onClose: () => void;
};
