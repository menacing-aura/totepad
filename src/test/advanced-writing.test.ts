import { describe, expect, it } from 'vitest';
import { resizeTable, tableHtml, reviewWriting, textRange } from '@/lib/writing-tools';
import { markdownHtml } from '@/components/AdvancedWritingTools';

describe('advanced writing tools',()=>{
  it('preserves cells while resizing and caps table size',()=>{
    expect(resizeTable([['A','B'],['C','D']],3,1)).toEqual([['A'],['C'],['']]);
    const capped=resizeTable([],100,100);
    expect(capped).toHaveLength(12);expect(capped[0]).toHaveLength(8);
  });
  it('creates accessible tables without executing cell or caption HTML',()=>{
    const root=document.createElement('div');
    root.innerHTML=tableHtml([['Name','Value'],['<script>alert(1)</script>','A&B']],'Comparison <img src=x>',true);
    expect(root.querySelectorAll('th[scope="col"]')).toHaveLength(2);
    expect(root.querySelectorAll('td')).toHaveLength(2);
    expect(root.querySelector('td')?.textContent).toBe('<script>alert(1)</script>');
    expect(root.querySelector('caption')?.textContent).toBe('Comparison <img src=x>');
    expect(root.querySelector('script,img')).toBeNull();
  });
  it('renders Markdown formatting but excludes raw HTML, images, and unsafe links',()=>{
    const root=document.createElement('div');
    root.innerHTML=markdownHtml('# Heading\n\n**Bold**\n\n- Item\n\n<script>alert(1)</script>\n\n![x](https://example.com/x.png)\n\n[bad](javascript:alert%281%29)');
    expect(root.querySelector('h1')?.textContent).toBe('Heading');
    expect(root.querySelector('strong')?.textContent).toBe('Bold');
    expect(root.querySelector('li')?.textContent).toBe('Item');
    expect(root.querySelector('img,script')).toBeNull();
    expect(root.querySelector('a')?.getAttribute('href')).not.toContain('javascript:');
  });
  it('identifies repeated words with an exact replacement range',()=>{
    const text='We write the the story.';
    const issue=reviewWriting(text).find(issue=>issue.kind==='repetition')!;
    expect(issue.replacement).toBe('the');expect(text.slice(issue.start,issue.end)).toBe('the the');
    expect(reviewWriting('The theater is open.').filter(issue=>issue.kind==='repetition')).toHaveLength(0);
  });
  it('flags sentences over 25 words but not 25-word sentences',()=>{
    expect(reviewWriting(Array(25).fill('word').join(' ')+'.').filter(issue=>issue.kind==='long')).toHaveLength(0);
    expect(reviewWriting(Array(26).fill('word').join(' ')+'.').filter(issue=>issue.kind==='long')).toHaveLength(1);
  });
  it('flags possible fillers as complete words only',()=>{
    expect(reviewWriting('Really, a very good idea just works.').filter(issue=>issue.kind==='filler').map(issue=>issue.text)).toEqual(['Really','very','just']);
    expect(reviewWriting('Every adjustment helps.')).toEqual([]);
  });
  it('locates suggestions across formatted text without selecting unrelated content',()=>{
    const root=document.createElement('div');root.innerHTML='We write <b>the</b> the story.';
    expect(textRange(root,9,16)?.toString()).toBe('the the');
    expect(textRange(root,100,110)).toBeNull();
  });
});