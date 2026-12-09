import { type StructureRenderer, StructureLink } from './CardSections';

/** Renderizador por defecto: cada estructura enlaza con su ficha del atlas. */
export const linkToCard: StructureRenderer = (structure) => <StructureLink structure={structure} />;
