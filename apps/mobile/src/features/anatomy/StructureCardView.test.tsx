import { ATLAS_IDS, makeCard, makeRelation } from '@anatomy-lab/anatomy-domain/testing';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { StructureCardView } from './StructureCardView';

describe('ficha anatómica', () => {
  it('ordena el contenido por el tipo de estructura y enlaza las relacionadas', async () => {
    const card = makeCard(ATLAS_IDS.muscle, {
      names: {
        es: {
          preferred: '[FICTICIO] Músculo de ejemplo A',
          synonyms: ['[FICTICIO] Sinónimo'],
          eponyms: [],
          abbreviations: [],
          obsolete: [],
        },
        en: {
          preferred: '[FICTITIOUS] Example muscle A',
          synonyms: [],
          eponyms: [],
          abbreviations: [],
          obsolete: [],
        },
        la: {
          preferred: 'Musculus exemplaris',
          synonyms: [],
          eponyms: [],
          abbreviations: [],
          obsolete: [],
        },
      },
    });
    const relations = [
      makeRelation('INNERVATED_BY', ATLAS_IDS.nerve, {
        canonical_type: 'INNERVATES',
        direction: 'incoming',
        modality: 'MOTOR',
      }),
      makeRelation('ARTICULATES_WITH', ATLAS_IDS.boneA, { category: 'STRUCTURAL' }),
    ];
    const open = jest.fn();

    await render(
      <StructureCardView
        card={card}
        relations={relations}
        systems={[
          {
            code: 'muscular',
            name: { es: 'Sistema muscular', en: 'Muscular system', la: '' },
          } as never,
        ]}
        onOpenStructure={open}
      />,
    );

    expect(screen.getByText('[FICTICIO] Músculo de ejemplo A')).toBeOnTheScreen();
    expect(screen.getByText('Musculus exemplaris')).toBeOnTheScreen();
    expect(
      screen.getByText('Contenido FICTICIO de prueba: no es anatomía validada.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Inervación')).toBeOnTheScreen();
    expect(screen.getByText('motora')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: '[FICTICIO] Nervio de ejemplo' }));
    expect(open).toHaveBeenCalledWith(ATLAS_IDS.nerve);
    // Lo que no encaja en ninguna sección del tipo va a «Relaciones».
    expect(screen.getByText('Relaciones')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: '[FICTICIO] Hueso de ejemplo A' })).toBeOnTheScreen();
    expect(screen.getByText(/Sistema muscular/)).toBeOnTheScreen();
    expect(screen.getByText(/Sinónimo/)).toBeOnTheScreen();
    expect(screen.getByText(/Manual de ejemplo para desarrollo/)).toBeOnTheScreen();
  });

  it('muestra el estado de la revisión académica', async () => {
    const card = makeCard(ATLAS_IDS.nerve, {
      is_fictitious: false,
      academic_review: { status: 'PENDING', reviewed_at: null },
    });

    await render(<StructureCardView card={card} relations={[]} onOpenStructure={jest.fn()} />);

    expect(screen.getByText(/Pendiente de revisión académica/)).toBeOnTheScreen();
    expect(screen.queryByText(/FICTICIO de prueba/)).toBeNull();
  });
});
