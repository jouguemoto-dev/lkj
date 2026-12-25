import { Song } from '../types';

export const CURRENT_SEED_VERSION = 2;

export function createInitialSeedSongs(): Song[] {
  const now = Date.now();
  const base: Array<{
    id: string;
    title: string;
    artist: string;
    group: string;
    originalKey: string;
    isFavorite: boolean;
    content: string;
  }> = [
    {
      id: 'seed-emaus',
      title: 'Emaús',
      artist: 'Morada',
      group: 'Adoração',
      originalKey: 'B',
      isFavorite: true,
      content: `[Intro]
G#m7  E  B  F#

[Verso]
G#m7        E
B           F#
G#m7        E
B           F#

[Pré-Refrão]
C#m7        E
G#m7        F#

[Refrão]
B           F#
G#m7        E
B           F#
C#m7        E

[Ponte]
E           F#
G#m7        B/D#
E           F#
G#m7        F#`,
    },
    {
      id: 'seed-bondade-de-deus',
      title: 'Bondade de Deus',
      artist: 'Isaías Saad',
      group: 'Adoração',
      originalKey: 'G',
      isFavorite: true,
      content: `[Intro]
G  G/B  C  G/B  D

[Verso]
G           C           G
Em          D           C
G/B         C           G
Em          D           C

[Refrão]
C           G
C           G     D
C           G     D/F#  Em
C           D     G

[Ponte]
G/B         C           D     G
G/B         C           D     Em
G/B         C           D     G`,
    },
    {
      id: 'seed-lugar-secreto',
      title: 'Lugar Secreto',
      artist: 'Gabriela Rocha',
      group: 'Oração',
      originalKey: 'C',
      isFavorite: false,
      content: `[Intro]
F  Am7  G

[Verso]
F           Am7         G
F           Am7         G
F           Am7         G
Dm7         Am7         G

[Refrão]
F           G
Am7         G/B
F           G
Am7         G

[Ponte]
F           G           Am7
Em7         F           G`,
    },
    {
      id: 'seed-quao-grande-e-o-meu-deus',
      title: 'Quão Grande é o Meu Deus',
      artist: 'Soraya Moraes',
      group: 'Geral',
      originalKey: 'A',
      isFavorite: true,
      content: `[Intro]
A  F#m7  D  E

[Verso]
A           E/G#        F#m7
D           E           A
A           E/G#        F#m7
D           E           A

[Refrão]
A           E/G#        F#m7
D           E           A
F#m7        D           E     A

[Ponte]
A           F#m7        D     E`,
    },
    {
      id: 'seed-canaa-celebra',
      title: 'A Ele a Glória',
      artist: 'Diante do Trono',
      group: 'Santa Ceia',
      originalKey: 'Em',
      isFavorite: false,
      content: `[Intro]
Em  C  D  Em

[Verso]
Em          C
D           Em
Em          C
D           Em

[Refrão]
Em          C
G           D
Em          C
D           Em

[Final]
C  D  Em`,
    },
    {
      id: 'seed-deserto',
      title: 'Deserto',
      artist: 'Maria Marçal',
      group: 'Jovens',
      originalKey: 'D',
      isFavorite: false,
      content: `[Intro]
Bm7  G  D  A

[Verso]
D           A/C#
Bm7         G
D           A
Bm7         G

[Refrão]
D           A
Bm7         G
D           A
G           A     D

[Ponte]
Em7         G
D           A/C#
Em7         G     A`,
    },
    {
      id: 'seed-vitorioso-es',
      title: 'Vitorioso És',
      artist: 'Gabriel Guedes',
      group: 'Celebração',
      originalKey: 'A',
      isFavorite: false,
      content: `[Intro]
D  E  F#m7  A/C#

[Verso]
A           D
F#m7        E
A           D
F#m7        E

[Refrão]
D           E
F#m7        A/C#
D           E
F#m7        E

[Ponte]
D           E
F#m7        C#m7
D           E     A`,
    },
    {
      id: 'seed-tudo-entregarei',
      title: 'Tudo Entregarei',
      artist: 'Hinário / Tradicional',
      group: 'Comunhão',
      originalKey: 'D',
      isFavorite: false,
      content: `[Intro]
D  A7  D

[Verso]
D           A7          D
G           D/F#        A7
D           D7/F#       G
D/A         A7          D

[Refrão]
D           A7
A7          D
D           G
D/A   A7    D`,
    },
    {
      id: 'seed-caminho-no-deserto',
      title: 'Caminho no Deserto (Way Maker)',
      artist: 'Soraya Moraes',
      group: 'Igreja',
      originalKey: 'E',
      isFavorite: true,
      content: `[Intro]
A  E  B  C#m7

[Verso]
A           E
B           C#m7
A           E
B           C#m7

[Refrão]
A           E
B           C#m7
A           E
B           C#m7

[Ponte]
A           E
B           C#m7`,
    },
    {
      id: 'seed-ousado-amor',
      title: 'Ousado Amor',
      artist: 'Isaías Saad',
      group: 'Jovens',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
Em  D  C  G

[Verso]
Em          D           C
Em          D           C
Em          D           C     G

[Refrão]
Em          D           C     G
Em          D           C     G

[Ponte]
Em          D           C     G`,
    },
    {
      id: 'seed-nada-alem-do-sangue',
      title: 'Nada Além do Sangue',
      artist: 'Fernandinho',
      group: 'Santa Ceia',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
G  Em  D  C

[Verso]
G           Em
D           C
G           Em
D           C

[Refrão]
G           Em
D           C
G           Em
D           C`,
    },
    {
      id: 'seed-grandes-coisas',
      title: 'Grandes Coisas',
      artist: 'Fernandinho',
      group: 'Celebração',
      originalKey: 'D',
      isFavorite: false,
      content: `[Intro]
Bm  G  D  A

[Verso]
D           A/C#        Bm7
G           D           A
D           A/C#        Bm7
G           A           D

[Refrão]
Bm7         G           D     A
Bm7         G           D     A`,
    },
    {
      id: 'seed-faz-chover',
      title: 'Faz Chover',
      artist: 'Fernandinho',
      group: 'Adoração',
      originalKey: 'Em',
      isFavorite: false,
      content: `[Intro]
Em  C  G  D

[Verso]
Em          C
G           D
Em          C
G           D

[Refrão]
Em          C
G           D`,
    },
    {
      id: 'seed-me-atraiu',
      title: 'Me Atraiu',
      artist: 'Gabriela Rocha',
      group: 'Oração',
      originalKey: 'C',
      isFavorite: false,
      content: `[Intro]
F  G  Am7  C/E

[Verso]
F           G
Am7         C/E
F           G
Am7         G

[Refrão]
F           G
Em7         Am7
F           G
C`,
    },
    {
      id: 'seed-diz',
      title: 'Diz (You Say)',
      artist: 'Gabriela Rocha',
      group: 'Senhoras',
      originalKey: 'F',
      isFavorite: false,
      content: `[Intro]
F  Am7  Dm7  Bb

[Verso]
F           Am7
Dm7         Bb
F           Am7
Dm7         Bb

[Refrão]
F           Am7
Dm7         Bb
F           Am7
Dm7         Bb`,
    },
    {
      id: 'seed-a-casa-e-sua',
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      group: 'Igreja',
      originalKey: 'D',
      isFavorite: true,
      content: `[Intro]
D  G  Bm7  A

[Verso]
D           G
Bm7         A
D           G
Bm7         A

[Refrão]
D           G
Bm7         A
G           A     D`,
    },
    {
      id: 'seed-lindo-es',
      title: 'Lindo És',
      artist: 'Juliano Son',
      group: 'Adoração',
      originalKey: 'E',
      isFavorite: false,
      content: `[Intro]
C#m7  A  E  B

[Verso]
C#m7        A
E           B
C#m7        A
E           B

[Refrão]
C#m7        A
E           B`,
    },
    {
      id: 'seed-agnus-dei',
      title: 'Agnus Dei (Aleluia)',
      artist: 'Michael W. Smith',
      group: 'Igreja',
      originalKey: 'A',
      isFavorite: false,
      content: `[Intro]
A  D/A  A  E/G#

[Verso]
A           D/A         A
A           D/A         E
A           D/A         F#m7  E

[Refrão]
A           E/G#
F#m7        D
A           E
D           A`,
    },
    {
      id: 'seed-aclame-ao-senhor',
      title: 'Aclame ao Senhor',
      artist: 'Diante do Trono',
      group: 'Senhores',
      originalKey: 'A',
      isFavorite: false,
      content: `[Intro]
A  E  F#m7  D

[Verso]
A           E
F#m7        E     D
A/C#        D     A/E   F#m7
G           D/F#  E

[Refrão]
A           F#m7
D           E
A           F#m7
D           E     A`,
    },
    {
      id: 'seed-porque-ele-vive',
      title: 'Porque Ele Vive',
      artist: 'Harpa Cristã',
      group: 'Senhores',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
G  C  G  D

[Verso]
G           G7          C
G           Em          Am    D
G           G7          C     Cm
G           D           G

[Refrão]
G           G7          C
G           D
G           G7          C     Cm
G           D           G`,
    },
    {
      id: 'seed-grandioso-es-tu',
      title: 'Grandioso És Tu',
      artist: 'Harpa Cristã',
      group: 'Senhoras',
      originalKey: 'Bb',
      isFavorite: false,
      content: `[Intro]
Bb  Eb  Bb  F

[Verso]
Bb          Eb
Bb          F     Bb
Bb          Eb
Bb          F     Bb

[Refrão]
Bb          Eb          Bb
Gm          Cm    F
Bb          Eb          Bb
Cm          F     Bb`,
    },
    {
      id: 'seed-raridade',
      title: 'Raridade',
      artist: 'Anderson Freire',
      group: '30+',
      originalKey: 'C',
      isFavorite: false,
      content: `[Intro]
C  G/B  Am7  F

[Verso]
C           G/B         Am7
F           Dm7         G
C           G/B         Am7
F           G           C

[Refrão]
F           G           Em7   Am7
Dm7         G           C     C7
F           G           Em7   Am7
Dm7         G           C`,
    },
    {
      id: 'seed-ressuscita-me',
      title: 'Ressuscita-me',
      artist: 'Aline Barros',
      group: '30+',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
G  D/F#  Em7  C

[Verso]
G           D/F#
Em7         C
G           D/F#
Em7         C

[Refrão]
G           D/F#
Em7         C
Am7         G/B
C           D     G`,
    },
    {
      id: 'seed-sonda-me-usa-me',
      title: 'Sonda-me, Usa-me',
      artist: 'Aline Barros',
      group: 'Comunhão',
      originalKey: 'D',
      isFavorite: false,
      content: `[Intro]
D  A/C#  Bm7  G

[Verso]
D           A/C#        Bm7
G           Em7         A
D           A/C#        Bm7
G           A           D

[Refrão]
D           A/C#        Bm7
G           A           D`,
    },
    {
      id: 'seed-eu-navegarei',
      title: 'Eu Navegarei',
      artist: 'Tradicional',
      group: 'Oração',
      originalKey: 'Am',
      isFavorite: false,
      content: `[Intro]
Am  G  F  E

[Verso]
Am          G
F           E
Am          G
F           E

[Refrão]
Am          G
F           E`,
    },
    {
      id: 'seed-pedro-tiago-joao',
      title: 'Pedro, Tiago, João no Barquinho',
      artist: 'Infantil',
      group: 'Crianças',
      originalKey: 'C',
      isFavorite: false,
      content: `[Intro]
C  G7  C

[Verso]
C           G7
G7          C
C           F
G7          C`,
    },
    {
      id: 'seed-meu-barquinho',
      title: 'Meu Barquinho',
      artist: 'Giselli Cristina',
      group: 'Crianças',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
G  D/F#  Em  C

[Verso]
G           D/F#
Em          C
G           D/F#
C           D     G

[Refrão]
G           D/F#
Em          C
G           D     G`,
    },
    {
      id: 'seed-deus-de-promessas',
      title: 'Deus de Promessas',
      artist: 'Toque no Altar',
      group: 'Geral',
      originalKey: 'A',
      isFavorite: false,
      content: `[Intro]
A  E/G#  F#m7  D

[Verso]
A           E/G#        F#m7
D           Bm7         E
A           E/G#        F#m7
D           E           A

[Refrão]
A           E/G#
F#m7        D
Bm7         E
D/F#  E/G#  A`,
    },
    {
      id: 'seed-te-agradeco',
      title: 'Te Agradeço',
      artist: 'Kleber Lucas',
      group: 'Celebração',
      originalKey: 'E',
      isFavorite: false,
      content: `[Intro]
E  B/D#  C#m7  A

[Verso]
E           B/D#
C#m7        A
E           B/D#
A           B     E

[Refrão]
E           B/D#
C#m7        A
E           B
A           B     E`,
    },
    {
      id: 'seed-alvo-mais-que-a-neve',
      title: 'Alvo Mais que a Neve',
      artist: 'Harpa Cristã',
      group: 'Santa Ceia',
      originalKey: 'G',
      isFavorite: false,
      content: `[Intro]
G  C  G  D

[Verso]
G           C           G
D           G
G           C           G
D           G

[Refrão]
G           C
D           G
G           C
D           G`,
    },
  ];

  return base.map((item, idx) => ({
    ...item,
    isProgressionOnly: true,
    createdAt: now - (base.length - idx) * 1000,
    updatedAt: now - (base.length - idx) * 1000,
  }));
}
