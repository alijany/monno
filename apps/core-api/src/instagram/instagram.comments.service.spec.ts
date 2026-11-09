import { of, throwError } from 'rxjs';
import {
  InstagramCommentError,
  InstagramCommentsService,
} from './instagram.comments.service';

describe('InstagramCommentsService', () => {
  const http = {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  };
  const service = new InstagramCommentsService(
    http as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('paginates with cursors without following token-bearing next URLs', async () => {
    http.get
      .mockReturnValueOnce(
        of({
          data: {
            data: [
              {
                id: 'c1',
                text: 'سلام',
                timestamp: '2026-09-21T10:00:00Z',
                from: { id: 'customer', username: 'traveler' },
              },
            ],
            paging: {
              next: 'https://example.test/?access_token=must-not-be-followed',
              cursors: { after: 'cursor-1' },
            },
          },
        }),
      )
      .mockReturnValueOnce(
        of({
          data: {
            data: [
              {
                id: 'c2',
                text: 'دوم',
                timestamp: '2026-09-21T10:01:00Z',
              },
            ],
          },
        }),
      )
      .mockReturnValueOnce(of({ data: { data: [] } }))
      .mockReturnValueOnce(of({ data: { data: [] } }));

    const result = await service.listComments('secret-token', 'media-1');

    expect(result.map((comment) => comment.id)).toEqual(['c1', 'c2']);
    expect(http.get.mock.calls[1][0]).toBe(
      'https://graph.instagram.com/v21.0/media-1/comments',
    );
    expect(http.get.mock.calls[1][1].params.after).toBe('cursor-1');
    expect(JSON.stringify(http.get.mock.calls)).not.toContain(
      'must-not-be-followed',
    );
  });

  it('returns the public reply id and requires confirmed deletion', async () => {
    http.post.mockReturnValueOnce(of({ data: { id: 123 } }));
    http.delete.mockReturnValueOnce(of({ data: { success: true } }));

    await expect(service.reply('token', 'c1', 'reply')).resolves.toEqual({
      id: '123',
    });
    await expect(service.delete('token', 'c1')).resolves.toBeUndefined();
  });

  it('classifies a Meta refusal as a non-retryable operation error', async () => {
    http.delete.mockReturnValueOnce(
      throwError(() => ({ response: { status: 400, data: { error: 'no' } } })),
    );

    await expect(service.delete('token', 'c1')).rejects.toMatchObject<
      Partial<InstagramCommentError>
    >({ operation: 'delete', retryable: false });
  });
});
