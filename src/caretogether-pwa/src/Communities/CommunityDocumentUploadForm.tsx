import { Button, List, ListItem, ListItemText } from '@mui/material';
import Grid from '@mui/material/Grid';
import { Community, UploadCommunityDocument } from '../GeneratedClient';
import { useCommunityCommand } from '../Model/DirectoryModel';
import { uploadCommunityFileToTenant } from '../Model/FilesModel';
import { useState } from 'react';
import { useBackdrop } from '../Hooks/useBackdrop';
import { useRequiredSelectedLocationContext } from '../Model/Data';
import { CancelButton } from '../Generic/CancelButton';

interface DrawerProps {
  onClose: () => void;
}
interface CommunityDocumentUploadProps extends DrawerProps {
  community: Community;
}
export function CommunityDocumentUpload({
  community,
  onClose,
}: CommunityDocumentUploadProps) {
  const [documentFiles, setDocumentFiles] = useState<FileList | null>(null);
  const { organizationId, locationId } = useRequiredSelectedLocationContext();

  const withBackdrop = useBackdrop();

  const uploadCommunityDocument = useCommunityCommand(
    (communityId, documentId: string, fileName: string) => {
      const command = new UploadCommunityDocument();
      command.communityId = communityId;
      command.uploadedDocumentId = documentId;
      command.uploadedFileName = fileName;
      return command;
    }
  );

  async function upload() {
    await withBackdrop(async () => {
      for (const documentFile of Array.from(documentFiles!)) {
        const documentId = await uploadCommunityFileToTenant(
          organizationId,
          locationId,
          community.id!,
          documentFile
        );
        await uploadCommunityDocument(
          community.id!,
          documentId,
          documentFile.name
        );
      }
      //TODO: Error handling (start with a basic error dialog w/ request to share a screenshot, and App Insights logging)
      onClose();
    });
  }

  function formatSize(size: number) {
    if (size / 1024 / 1024 / 1024 > 1) {
      return (size / 1024 / 1024 / 1024).toFixed(1) + ' GB';
    } else if (size / 1024 / 1024 > 1) {
      return (size / 1024 / 1024).toFixed(1) + ' MB';
    } else if (size / 1024 > 1) {
      return (size / 1024).toFixed(1) + ' kB';
    } else {
      return size.toFixed(0) + ' B';
    }
  }

  return (
    <Grid container spacing={2} sx={{ maxWidth: 500 }}>
      <Grid size={12}>
        <h3>Upload Organization Documents</h3>
      </Grid>
      <Grid size={12}>
        <p>Select one or more documents to upload for this organization.</p>
      </Grid>
      <Grid size={12}>
        <input
          accept="*/*"
          multiple={true}
          id="community-document-file"
          type="file"
          onChange={async (e) => {
            setDocumentFiles(e.target.files);
          }}
        />
      </Grid>
      <Grid size={12}>
        <List dense disablePadding>
          {documentFiles &&
            Array.from(documentFiles).map((documentFile, i) => (
              <ListItem key={i}>
                <ListItemText
                  primary={documentFile.name}
                  secondary={formatSize(documentFile.size)}
                />
              </ListItem>
            ))}
        </List>
      </Grid>
      <Grid
        size={12}
        sx={{
          textAlign: 'right',
          '& > .MuiButton-root': { width: { xs: '100%', sm: 'auto' } },
        }}
      >
        <CancelButton
          sx={{ marginRight: { xs: 0, sm: 2 }, mb: { xs: 1, sm: 0 } }}
          onClick={onClose}
        >
          Cancel
        </CancelButton>
        <Button
          color="primary"
          variant="contained"
          disabled={documentFiles == null || documentFiles.length === 0}
          onClick={upload}
        >
          Upload
        </Button>
      </Grid>
    </Grid>
  );
}
